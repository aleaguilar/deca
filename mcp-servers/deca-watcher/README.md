# DECA Migration Watcher MCP Server

A Model Context Protocol (MCP) server that provides real-time migration detection and impact analysis for AI coding assistants.

## Features

- **Real-time File Watching**: Monitors migration files for changes
- **Migration Detection**: Identifies SQL migrations, Prisma schemas, and ORM patterns
- **Impact Analysis**: Analyzes which files read/write to specific database fields
- **Risk Assessment**: Calculates risk level for schema changes
- **Pending Tracking**: Tracks migrations that need impact analysis

## Installation

```bash
cd mcp-servers/deca-watcher
npm install
npm run build
```

## Configuration

### Cursor IDE

Add to `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "deca-watcher": {
      "command": "node",
      "args": ["/path/to/mcp-servers/deca-watcher/dist/index.js"],
      "env": {
        "DECA_WORKSPACE": "/path/to/your/project"
      }
    }
  }
}
```

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "deca-watcher": {
      "command": "node",
      "args": ["/path/to/mcp-servers/deca-watcher/dist/index.js"],
      "env": {
        "DECA_WORKSPACE": "/path/to/your/project"
      }
    }
  }
}
```

## Tools

### `check_pending_migrations`

Check if there are pending migrations that need impact analysis.

```
→ check_pending_migrations
✅ No pending migrations. Safe to proceed.
```

Or if migrations are pending:

```
⚠️ 2 pending migration(s):

- migrations/001_add_email.sql (created)
  Tables: users
  Impact analyzed: No

🚨 1 migration(s) need impact analysis!
```

### `analyze_field_impact`

Analyze the impact of changing a database field.

```
→ analyze_field_impact { "fieldSpec": "users.email" }

🗄️ Impact Analysis: users.email

🟠 Risk Level: HIGH

📖 READ BY (6 locations):
   ├── getUserByEmail() in src/auth/service.ts:42
   ├── sendWelcomeEmail() in src/email/sender.ts:18
   ...

✏️ WRITTEN BY (3 locations):
   ├── createUser() in src/users/repository.ts:28
   ...

📁 AFFECTED FILES (5):
   ├── src/auth/service.ts
   ...

⚠️ MIGRATION ADVICE:
   This is a high-risk change. Consider:
   1. Add new field, dual-write to both
   2. Update all reads to use new field
   3. Remove old field
```

### `list_tables`

List all database tables detected in the codebase.

```
→ list_tables

📊 Database Tables Detected

Found 5 tables:

📦 users
   Reads: 12 | Writes: 4
   Files: src/auth/service.ts, src/users/repository.ts, ...

📦 products
   Reads: 8 | Writes: 2
   Files: src/products/service.ts, ...
```

### `migration_check`

Check if text contains migration keywords.

```
→ migration_check { "text": "Let's rename users.email to primary_email" }

🚨 MIGRATION ALERT!

Detected keywords: rename

⚠️ Before proceeding, run:
   analyze_field_impact users.email
```

### `mark_migration_analyzed`

Mark a migration file as having been analyzed.

```
→ mark_migration_analyzed { "filePath": "migrations/001_add_email.sql" }
✅ Migration migrations/001_add_email.sql marked as analyzed.
```

## Resources

### `deca://migrations/pending`

JSON list of pending migration files.

### `deca://tables/usage`

JSON object with table usage statistics.

## How It Works

1. **File Watching**: Uses `chokidar` to watch for changes in:
   - `**/migrations/**`
   - `**/schema.prisma`
   - `**/db/migrate/**`
   - `**/*.sql`

2. **Detection Patterns**: Identifies migrations via:
   - SQL keywords: `ALTER TABLE`, `CREATE TABLE`, etc.
   - ORM patterns: Prisma model definitions, Supabase queries
   - File patterns: Migration directories, schema files

3. **Impact Analysis**: Scans source files for:
   - Supabase: `.from('table').select(...)`
   - Prisma: `prisma.table.findMany(...)`
   - SQL: `SELECT ... FROM table`

4. **Risk Calculation**:
   - LOW: 0-1 usages
   - MEDIUM: 2-4 usages
   - HIGH: 5-9 usages
   - CRITICAL: 10+ usages

## Integration with AI Workflows

The MCP server is designed to be used by AI assistants during coding sessions:

1. **Proactive Checks**: AI calls `migration_check` when user mentions schema changes
2. **Impact Analysis**: AI calls `analyze_field_impact` before proposing migrations
3. **Safe Migrations**: AI uses risk level to propose phased migration plans
4. **Tracking**: AI calls `mark_migration_analyzed` after reviewing impact

## Development

```bash
npm run dev    # Run with tsx in development
npm run build  # Build TypeScript
npm start      # Run built version
```

## License

MIT

