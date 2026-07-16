# M-Wallet: Notion-based Subscription Tracker & Wallet Manager

English | [简体中文](./README.md)

A lightweight subscription management and personal wallet application built with Next.js 16. Real-time synchronization with your Notion database keeps your finances organized and visible.

![M-Wallet Screenshot](./example.png)

## Features

- **Real-time Notion Sync**: Read subscription data directly from your Notion database.
- **Subscription Tracking**: Track service fees with monthly/yearly statistics.
- **Financial Overview**: Automatically calculate monthly spending, yearly balance, and daily average cost.
- **Privacy Lock**: Support for a lock password to protect your sensitive information.
- **Modern Design**: Smooth UI/UX powered by Tailwind CSS, Framer Motion, and Lucide Icons.
- **i18n Support**: Native support for Chinese and English.

## Installation

As this project uses a Monorepo structure managed by Turborepo, please follow these steps:

1. **Clone the repository**:

   ```bash
   git clone https://github.com/busyhe/m-wallet.git
   cd m-wallet
   ```

2. **Install dependencies**:

   ```bash
   pnpm install
   ```

3. **Configure environment variables**:
   Create a `.env.local` file in the `apps/web` directory:

   ```bash
   NOTION_TOKEN=your_notion_internal_integration_token
   NOTION_DATABASE_ID=your_notion_database_id
   LOCK_PASSWORD=your_secure_password
   SESSION_SECRET=generate_a_random_secret_with_at_least_32_characters
   NEXT_PUBLIC_GA_ID=G-XXXXXXXXXX
   NEXT_PUBLIC_ANALYTICS_ENABLED=false
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   NEXT_PUBLIC_LANGUAGE=en
   ```

   - `NOTION_TOKEN`: Your Notion integration token.
   - `NOTION_DATABASE_ID`: The ID of your Notion database.
   - `LOCK_PASSWORD`: Access password for the application.
   - `SESSION_SECRET`: Random session-signing secret of at least 32 characters. Required in production.
   - `NEXT_PUBLIC_ANALYTICS_ENABLED`: Google Analytics loads only when explicitly set to `true`.
   - `NEXT_PUBLIC_APP_URL`: The deployed application URL used in metadata.
   - `NEXT_PUBLIC_LANGUAGE`: Default language (`zh` or `en`); users can switch it in Settings.

   > Protected pages fail closed in production when `LOCK_PASSWORD` or a valid `SESSION_SECRET` is missing. `AUTH_DISABLED=true` is development-only.

4. **Prepare the Notion database**:

   | Property                      | Notion type                                                        | Required          |
   | ----------------------------- | ------------------------------------------------------------------ | ----------------- |
   | Name                          | Title                                                              | Yes               |
   | Icon                          | URL                                                                | No                |
   | Price                         | Number                                                             | Yes               |
   | Currency                      | Select: `CNY` / `USD`                                              | Yes               |
   | Cycle                         | Select: `monthly` / `quarterly` / `yearly` / `one-time` / `custom` | Yes               |
   | CustomCycleDays               | Number                                                             | For custom cycles |
   | StartDate / EndDate           | Date                                                               | Start date only   |
   | Description / BundledServices | Rich text                                                          | No                |
   | Category / Color              | Select                                                             | No                |
   | Position                      | Number                                                             | Yes               |

## Deploy on Vercel

The easiest way to deploy a Next.js app is to use the [Vercel Platform](https://vercel.com/new).

1. Copy this Notion template

   [Notion Demo Page](https://busyhe.notion.site/314bba2b2ae780a09b5ccdbc6fe0bce6?v=314bba2b2ae780b8a9e4000cb5128383&pvs=74)

2. Click the button below to deploy:

   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fbusyhe%2Fm-wallet)

3. Configure environment variables:
   - Set `NOTION_TOKEN` to your Notion integration token
   - Set `NOTION_DATABASE_ID` to your Notion database ID
   - Set `LOCK_PASSWORD` to your access password
   - Set `SESSION_SECRET` to a random value of at least 32 characters
   - Set `NEXT_PUBLIC_APP_URL` to the deployed HTTPS URL
   - Set `NEXT_PUBLIC_GA_ID` to your Google Analytics ID (optional)

4. Deploy and enjoy your wallet app!

You can also deploy manually by pushing to a GitHub repository connected to Vercel.

## Development & Deployment

### Local Development

```bash
pnpm dev
```

### Build

```bash
pnpm build
```

### Quality checks

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
```

Monthly and yearly “actual” spending stop at the current date. Different currencies are never added directly; the home page displays them separately and the stats page provides a currency selector.

See the [architecture document](./docs/architecture.md) for data boundaries and security details.

## License

[MIT License](./LICENSE)
