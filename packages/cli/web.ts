import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'

export async function web(args: string[]) {
  const port = args.length ? Number(args[1]) : 4173
  if (
    args.length &&
    (args.length !== 2 || args[0] !== '--port' || !Number.isInteger(port) || port < 0 || port > 65535)
  )
    throw Error('Usage: unrattle web [--port 4173]')
  const page = readFileSync(new URL('./index.html', import.meta.url))
  const server = createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
    if (!['/', '/index.html'].includes(req.url?.split('?')[0] ?? '')) return res.writeHead(404).end()
    res
      .writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; worker-src blob:; font-src data:; img-src data:; frame-ancestors 'none'",
      })
      .end(page)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (address && typeof address !== 'string')
    console.log('Unrattle playground  http://127.0.0.1:' + address.port + '/\nPress Ctrl+C to stop.')
}
