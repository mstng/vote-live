const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const PORT = process.env.PORT || 8080;

// 静的ファイルのMIMEタイプ
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css',
  '.js':   'application/javascript',
};

// HTTPサーバー：public/ フォルダのファイルを配信する
const server = http.createServer((req, res) => {
  // クエリストリング（?host=true など）を除いてからパスを解決する
  const urlPath = req.url.split('?')[0];
  const filePath = path.join(__dirname, 'public', urlPath === '/' ? 'index.html' : urlPath);
  const ext = path.extname(filePath);

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'text/plain' });
    res.end(data);
  });
});

// WebSocketサーバー（HTTPサーバーに相乗りして同じポートを使う）
const wss = new WebSocket.Server({ server });

// 投票データをメモリで管理
let votes = { agree: 0, disagree: 0, neutral: 0 };

function broadcast(data) {
  const message = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

wss.on('connection', (ws) => {
  console.log(`接続: 現在${wss.clients.size}台`);

  // 接続直後に現在の投票状況を送る
  ws.send(JSON.stringify({ type: 'update', result: votes }));

  ws.on('message', (data) => {
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      console.error('不正なメッセージ:', data);
      return;
    }

    if (message.type === 'vote') {
      if (message.choice in votes) {
        votes[message.choice]++;
        broadcast({ type: 'update', result: votes });
        console.log('投票:', message.choice, votes);
      }
    } else if (message.type === 'cancel') {
      // 取り消し：0未満にはしない
      if (message.choice in votes && votes[message.choice] > 0) {
        votes[message.choice]--;
        broadcast({ type: 'update', result: votes });
        console.log('取り消し:', message.choice, votes);
      }
    } else if (message.type === 'reset') {
      votes = { agree: 0, disagree: 0, neutral: 0 };
      broadcast({ type: 'update', result: votes });
      console.log('リセット');
    }
  });

  ws.on('close', () => {
    console.log(`切断: 残り${wss.clients.size}台`);
  });
});

server.listen(PORT, () => {
  console.log(`サーバー起動 → http://localhost:${PORT}`);
});
