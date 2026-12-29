const { createServer } = require('node:net')

// This is a deliberately small RESP fixture, not a substitute for a Redis deployment.
// Reject every command outside the session-store path exercised by the packed consumer.
function parseCommand(buffer) {
  const line = offset => {
    const end = buffer.indexOf('\r\n', offset)
    return end === -1 ? null : { text: buffer.subarray(offset, end).toString(), next: end + 2 }
  }
  const header = line(0)
  if (!header) return null
  if (!header.text.startsWith('*')) throw new Error('Expected RESP array')
  const count = Number(header.text.slice(1))
  if (!Number.isInteger(count) || count < 1) throw new Error('Invalid RESP array length')
  const values = []
  let offset = header.next
  for (let index = 0; index < count; index += 1) {
    const length = line(offset)
    if (!length) return null
    if (!length.text.startsWith('$')) throw new Error('Expected RESP bulk string')
    const size = Number(length.text.slice(1))
    if (!Number.isInteger(size) || size < 0) throw new Error('Invalid RESP bulk length')
    if (buffer.length < length.next + size + 2) return null
    values.push(buffer.subarray(length.next, length.next + size).toString())
    offset = length.next + size + 2
    if (buffer.subarray(offset - 2, offset).toString() !== '\r\n') throw new Error('Invalid RESP terminator')
  }
  return { values, bytes: offset }
}

async function startRedisProtocolFixture() {
  const entries = new Map()
  const commands = []
  const sockets = new Set()
  const server = createServer(socket => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
    let pending = Buffer.alloc(0)
    socket.on('data', chunk => {
      pending = Buffer.concat([pending, chunk])
      while (pending.length) {
        let parsed
        try {
          parsed = parseCommand(pending)
        } catch (error) {
          socket.destroy(error)
          return
        }
        if (!parsed) return
        pending = pending.subarray(parsed.bytes)
        const [name, ...args] = parsed.values
        const command = name.toUpperCase()
        commands.push([command, ...args])
        if (command === 'HELLO') {
          socket.write('%7\r\n+server\r\n+redis\r\n+version\r\n+7.2.0\r\n+proto\r\n:3\r\n+id\r\n:1\r\n+mode\r\n+standalone\r\n+role\r\n+master\r\n+modules\r\n*0\r\n')
        } else if (command === 'CLIENT' || command === 'SELECT') {
          socket.write('+OK\r\n')
        } else if (command === 'PING') {
          socket.write('+PONG\r\n')
        } else if (command === 'SET') {
          const [key, value] = args
          entries.set(key, value)
          socket.write('+OK\r\n')
        } else if (command === 'GET') {
          const value = entries.get(args[0])
          socket.write(value === undefined ? '_\r\n' : `$${Buffer.byteLength(value)}\r\n${value}\r\n`)
        } else if (command === 'EXPIRE') {
          socket.write(`:${entries.has(args[0]) ? 1 : 0}\r\n`)
        } else if (command === 'DEL' || command === 'UNLINK') {
          socket.write(`:${entries.delete(args[0]) ? 1 : 0}\r\n`)
        } else {
          socket.write('-ERR unsupported fixture command\r\n')
        }
      }
    })
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('The loopback fixture has no TCP address')
  return {
    port: address.port,
    commands,
    entries,
    close: async () => {
      for (const socket of sockets) socket.destroy()
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    },
  }
}

module.exports = { startRedisProtocolFixture }
