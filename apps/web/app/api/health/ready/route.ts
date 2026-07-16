import { NextResponse } from 'next/server'
import { getNotionConfig } from '@/lib/notion'

export async function GET() {
  try {
    const { client, databaseId } = getNotionConfig()
    await client.databases.retrieve({ database_id: databaseId })
    return NextResponse.json({ status: 'ready', timestamp: new Date().toISOString() })
  } catch {
    return NextResponse.json({ status: 'unavailable', timestamp: new Date().toISOString() }, { status: 503 })
  }
}
