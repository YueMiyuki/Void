# VOID // Anonymous Chat

A secure, ephemeral, anonymous chat platform. Built with Next.js 15.

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/YueMiyuki/Void)

## Features

- **Anonymous Identity**: Auto-generated usernames in `<word>-<word>` format (e.g., `storm-keeper`, `iron-smith`)
- **Ephemeral Rooms**: Rooms self-destruct after 60 minutes of inactivity
- **Owner Approval System**: Room owners must approve peers before they can join
- **Pre-approval Messages**: Pending users can send one message to the owner while waiting
- **Peer Voting**: Users can vote to elect a new room owner (>50% peers required)
- **File Sharing**: Upload and share files up to 5MB (images display inline)
- **Dual ID Modes**: Toggle between text slugs (`storm-keeper`) and hash IDs (`a7f3b2c9`)
- **Key Sequence Confirmation**: Critical actions require typing `X-E-E-E` to confirm (Who plays Titanfall?)


### Data Flow

1. Peers -- Websocket --> Workers -- Websocket --> Other peers


### Storage Model

| Key Pattern | Value | TTL |
|-------------|-------|-----|
| `room:{roomId}` | Full room JSON (users, messages, votes) | 1 hour |
| `slug:{slug}` | Room ID reference | 1 hour |

## Local Development

```bash
# Install dependencies
pnpm install

# Start development server
pnpm dev

# Open http://localhost:3000
```

In development mode, the app uses an in-memory store that resets on restart.

## Deploy to Cloudflare Workers

### Option 1: One-Click Deploy

Click the button above to deploy directly to Cloudflare Workers.

### Option 2: Manual Deploy

1. **Create KV Namespace**
   ```bash
   wrangler kv:namespace create VOID_KV
   ```

2. **Update wrangler.jsonc**
   Replace `YOUR_KV_NAMESPACE_ID` with the ID from step 1:
   ```json
   {
     "kv_namespaces": [
       {
         "binding": "VOID_KV",
         "id": "your-actual-kv-id"
       }
     ]
   }
   ```

3. **Build and Deploy**
   ```bash
   pnpm deploy:cf
   ```

### Deploy Commands

| Command | Description |
|---------|-------------|
| `pnpm build:cf` | Build for Cloudflare Workers |
| `pnpm preview:cf` | Build and preview locally with Wrangler |
| `pnpm deploy:cf` | Build and deploy to Cloudflare Workers |

## User Roles

| Role | Capabilities |
|------|-------------|
| **Owner** | Approve/reject users, disassemble room, share room links |
| **Peer** | Send messages, upload files, vote for new owner |
| **Pending** | Send one pre-approval message to owner |

## License

MIT
