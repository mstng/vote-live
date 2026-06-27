// WebSocketのURLをページのURLから自動で決める
// ローカル → ws://localhost:8080
// 本番    → wss://ドメイン名
const wsProtocol = location.protocol === 'https:' ? 'wss' : 'ws';
const wsUrl = `${wsProtocol}://${location.host}`;

const dot         = document.getElementById('dot');
const statusText  = document.getElementById('status-text');
const votedMsg    = document.getElementById('voted-msg');
const total       = document.getElementById('total');
const hostSection = document.getElementById('host-section');
const btnCancel   = document.getElementById('btn-cancel');

// URLパラメータ ?host=true のときホスト機能を表示
const isHost = new URLSearchParams(location.search).get('host') === 'true';
if (isHost) hostSection.style.display = 'block';

// 投票済みかどうか
let voted = false;
let myChoice = null;

// ── WebSocket 接続 ──
let ws;

function connect() {
  ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    dot.className = 'dot connected';
    statusText.textContent = '接続済み';
  };

  ws.onclose = () => {
    dot.className = 'dot disconnected';
    statusText.textContent = '切断（3秒後に再接続）';
    // 切断時は3秒後に再接続を試みる
    setTimeout(connect, 3000);
  };

  ws.onerror = () => {
    ws.close();
  };

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);

    if (message.type === 'update') {
      updateResult(message.result);
    } else if (message.type === 'reset') {
      resetVoteState();
    }
  };
}

connect();

// ── 投票ボタン ──
document.querySelectorAll('.btn[data-choice]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (voted) return;

    const choice = btn.dataset.choice;
    ws.send(JSON.stringify({ type: 'vote', choice }));

    // 投票済みにする
    voted = true;
    myChoice = choice;
    votedMsg.textContent = '投票しました！';
    btnCancel.style.display = 'inline-block';

    // ボタンを無効化し、選択ボタンを強調
    document.querySelectorAll('.btn[data-choice]').forEach(b => {
      b.disabled = true;
      if (b.dataset.choice === choice) b.classList.add('selected');
    });
  });
});

// ── 取り消しボタン ──
btnCancel.addEventListener('click', () => {
  if (!voted) return;
  ws.send(JSON.stringify({ type: 'cancel', choice: myChoice }));
  resetVoteState();
});

// 投票状態をリセットする共通処理
function resetVoteState() {
  voted = false;
  myChoice = null;
  votedMsg.textContent = '';
  btnCancel.style.display = 'none';
  document.querySelectorAll('.btn[data-choice]').forEach(b => {
    b.disabled = false;
    b.classList.remove('selected');
  });
}

// ── リセットボタン（ホストのみ） ──
document.getElementById('btn-reset').addEventListener('click', () => {
  if (confirm('投票をリセットしますか？')) {
    ws.send(JSON.stringify({ type: 'reset' }));
  }
});

// ── 結果の描画 ──
function updateResult(result) {
  const sum = result.agree + result.disagree + result.neutral;
  total.textContent = `（${sum}票）`;

  ['agree', 'disagree', 'neutral'].forEach(key => {
    const count = result[key];
    const pct = sum === 0 ? 0 : Math.round((count / sum) * 100);

    document.getElementById(`count-${key}`).textContent = count;
    document.getElementById(`bar-${key}`).style.width = `${pct}%`;
  });
}
