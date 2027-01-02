const { once } = require('node:events')

async function listenLoopback(server) {
  const listening = once(server, 'listening')
  server.listen(0, '127.0.0.1')
  await listening
  return `http://127.0.0.1:${server.address().port}`
}

async function closeLoopback(server) {
  if (!server?.listening) return
  server.closeAllConnections()
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}

module.exports = { listenLoopback, closeLoopback }
