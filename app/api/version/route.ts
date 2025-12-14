import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
  try {
    const buildIdPath = path.join(process.cwd(), 'public', 'build-id.json');
    
    if (fs.existsSync(buildIdPath)) {
      const buildInfo = JSON.parse(fs.readFileSync(buildIdPath, 'utf-8'));
      return NextResponse.json(buildInfo);
    }
    
    // Fallback if file doesn't exist
    return NextResponse.json({ buildId: 'unknown', timestamp: new Date().toISOString() });
  } catch (error) {
    return NextResponse.json({ buildId: 'error', timestamp: new Date().toISOString() }, { status: 500 });
  }
}
