import 'server-only'

import { Client } from '@notionhq/client'

let notionClient: Client | undefined

export interface NotionConfig {
  client: Client
  databaseId: string
}

export function getNotionConfig(): NotionConfig {
  const token = process.env.NOTION_TOKEN?.trim()
  const databaseId = process.env.NOTION_DATABASE_ID?.trim()
  if (!token || !databaseId) throw new Error('NOTION_TOKEN and NOTION_DATABASE_ID are required')

  notionClient ??= new Client({ auth: token, notionVersion: '2022-06-28' })
  return { client: notionClient, databaseId }
}
