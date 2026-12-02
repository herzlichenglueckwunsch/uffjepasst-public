<?php
declare(strict_types=1);
/*
 * SQLite-Datenbank in _data/sis.sqlite. Wird beim ersten Zugriff angelegt und
 * bei neuen Versionen still erweitert (Migrationen unten, nur anhängen!).
 * Spalten mit "_enc" enthalten ausschließlich Ciphertext (crypto.php).
 */

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    if (!is_dir(SIS_DATA)) @mkdir(SIS_DATA, 0750, true);
    $pfad = getenv('SIS_TEST_DB') ?: (SIS_DATA . '/sis.sqlite');
    $pdo = new PDO('sqlite:' . $pfad, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA journal_mode = WAL');
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec('PRAGMA busy_timeout = 5000');
    db_migrate($pdo);
    return $pdo;
}

function db_migrate(PDO $pdo): void
{
    $pdo->exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    $stand = (int) ($pdo->query("SELECT v FROM meta WHERE k = 'schema'")->fetchColumn() ?: 0);
    $schritte = db_migrations();
    if ($stand >= count($schritte)) return;
    $pdo->beginTransaction();
    try {
        for ($i = $stand; $i < count($schritte); $i++) $pdo->exec($schritte[$i]);
        $st = $pdo->prepare("INSERT INTO meta (k, v) VALUES ('schema', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v");
        $st->execute([(string) count($schritte)]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

/** Nur anhängen, nie ändern – jede Zeile ist ein Versionsschritt. */
function db_migrations(): array
{
    return [
        // 1: Grundschema
        <<<SQL
        CREATE TABLE settings (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at TEXT NOT NULL);

        CREATE TABLE accounts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL UNIQUE COLLATE NOCASE,
          display_name TEXT NOT NULL DEFAULT '',
          pw_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'crew',
          active INTEGER NOT NULL DEFAULT 1,
          must_change INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          last_login TEXT
        );

        CREATE TABLE sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
          token_hash TEXT NOT NULL UNIQUE,
          csrf TEXT NOT NULL,
          created_at TEXT NOT NULL,
          last_seen TEXT NOT NULL,
          expires_at TEXT NOT NULL
        );

        CREATE TABLE events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          slug TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          venue TEXT NOT NULL DEFAULT '',
          starts_at TEXT,
          ends_at TEXT,
          status TEXT NOT NULL DEFAULT 'active',
          settings TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE event_access (
          event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
          account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
          PRIMARY KEY (event_id, account_id)
        );

        CREATE TABLE members (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          phone_enc TEXT,
          phone_hint TEXT,
          account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
          duty TEXT NOT NULL DEFAULT 'on',
          shifts TEXT NOT NULL DEFAULT '[]',
          sort INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
        CREATE INDEX idx_members_event ON members(event_id);

        CREATE TABLE reports (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
          ref TEXT NOT NULL UNIQUE,
          kind TEXT NOT NULL DEFAULT 'report',
          status TEXT NOT NULL DEFAULT 'new',
          location TEXT,
          message_enc TEXT,
          person_enc TEXT,
          when_enc TEXT,
          reply_hash TEXT UNIQUE,
          unread_reply INTEGER NOT NULL DEFAULT 0,
          read_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX idx_reports_event ON reports(event_id, created_at);

        CREATE TABLE photos (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
          file TEXT NOT NULL,
          w INTEGER, h INTEGER, bytes INTEGER,
          created_at TEXT NOT NULL
        );

        CREATE TABLE messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
          side TEXT NOT NULL,
          account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
          body_enc TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
          account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
          author TEXT NOT NULL DEFAULT '',
          body_enc TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE push_subs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
          endpoint_hash TEXT NOT NULL UNIQUE,
          sub_enc TEXT NOT NULL,
          created_at TEXT NOT NULL,
          last_ok TEXT,
          fails INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE pages (
          slug TEXT PRIMARY KEY,
          title TEXT NOT NULL DEFAULT '',
          kind TEXT NOT NULL DEFAULT 'custom',
          html TEXT NOT NULL DEFAULT '',
          css TEXT NOT NULL DEFAULT '',
          blocks TEXT NOT NULL DEFAULT '[]',
          meta TEXT NOT NULL DEFAULT '{}',
          published INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE media (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          file TEXT NOT NULL,
          mime TEXT NOT NULL,
          bytes INTEGER NOT NULL,
          kind TEXT NOT NULL DEFAULT 'bild',
          created_at TEXT NOT NULL
        );

        CREATE TABLE stats (
          day TEXT NOT NULL,
          scope TEXT NOT NULL,
          k TEXT NOT NULL,
          metric TEXT NOT NULL,
          n INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (day, scope, k, metric)
        );

        CREATE TABLE stats_unique (
          day TEXT NOT NULL,
          scope TEXT NOT NULL,
          k TEXT NOT NULL,
          h TEXT NOT NULL,
          PRIMARY KEY (day, scope, k, h)
        );

        CREATE TABLE ratelimit (
          bucket TEXT PRIMARY KEY,
          n INTEGER NOT NULL,
          reset_at INTEGER NOT NULL
        );

        CREATE TABLE audit (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          actor TEXT NOT NULL,
          action TEXT NOT NULL,
          target TEXT,
          meta TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX idx_audit_created ON audit(created_at);
        SQL,

        // 2: Notruf quittieren/eskalieren, Zwei-Faktor-Anmeldung, Sprache der Meldung
        <<<SQL
        ALTER TABLE reports ADD COLUMN ack_at TEXT;
        ALTER TABLE reports ADD COLUMN ack_by TEXT;
        ALTER TABLE reports ADD COLUMN eskaliert_at TEXT;
        ALTER TABLE reports ADD COLUMN lang TEXT;
        CREATE INDEX idx_reports_notruf ON reports(kind, ack_at, eskaliert_at);
        ALTER TABLE accounts ADD COLUMN totp_enc TEXT;
        SQL,
    ];
}

function db_one(string $sql, array $p = []): ?array
{
    $st = db()->prepare($sql);
    $st->execute($p);
    $r = $st->fetch();
    return $r === false ? null : $r;
}

function db_all(string $sql, array $p = []): array
{
    $st = db()->prepare($sql);
    $st->execute($p);
    return $st->fetchAll();
}

function db_val(string $sql, array $p = [])
{
    $st = db()->prepare($sql);
    $st->execute($p);
    $v = $st->fetchColumn();
    return $v === false ? null : $v;
}

function db_run(string $sql, array $p = []): int
{
    $st = db()->prepare($sql);
    $st->execute($p);
    return $st->rowCount();
}

function db_insert(string $sql, array $p = []): int
{
    db_run($sql, $p);
    return (int) db()->lastInsertId();
}

/** Audit-Log: wer, wann, was. Keine IP, kein User-Agent. */
function audit(string $actor, string $action, ?string $target = null, ?array $meta = null): void
{
    try {
        db_run('INSERT INTO audit (actor, action, target, meta, created_at) VALUES (?, ?, ?, ?, ?)', [
            $actor, $action, $target, $meta ? json_encode($meta, JSON_UNESCAPED_UNICODE) : null, now_iso(),
        ]);
    } catch (Throwable $e) {
        error_log('[audit] ' . $e->getMessage());
    }
}
