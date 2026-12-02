# KNSM NextPlay

友人グループ「KNSM」向けの Steam ゲーム共有・管理アプリ（「やりたい」「プレイ済み」）。

## 技術スタック
- Next.js (App Router) + TypeScript + Tailwind CSS
- Neon (PostgreSQL) + Drizzle ORM + `@neondatabase/serverless`
- Vercel + GitHub Actions（日次 Steam 価格・発売日同期）

## ローカル開発
```bash
npm install
cp .env.example .env.local
# .env.local に DATABASE_URL と CRON_SECRET を設定
npm run db:push
npm run dev
```

## 環境変数
| 変数名 | 用途 |
| --- | --- |
| `DATABASE_URL` | Neon PostgreSQL の Pooled 接続 URL |
| `DATABASE_URL_UNPOOLED` | （任意）マイグレーション用 Direct 接続 URL |
| `CRON_SECRET` | `POST /api/cron/sync-steam` 保護用シークレットトークン |

## 日次 Steam 同期（GitHub Actions）
`.github/workflows/daily-sync.yml` により、毎日 **日本時間 05:00（UTC 20:00）** に全登録ゲームの日本円価格・割引率・発売状況を自動更新します。手動実行（`workflow_dispatch`）にも対応しています。

### 必要な GitHub Secrets
リポジトリの **Settings → Secrets and variables → Actions** に以下を設定してください：
- `APP_URL`: デプロイ先の本番 URL（例: `https://knsm-nextplay.vercel.app`）
- `CRON_SECRET`: Vercel の環境変数 `CRON_SECRET` と同じ値
