// Odd or Even — Hand Cricket Game Engine

const ALLOWED_NUMBERS = [1, 2, 3, 4, 5, 6, 10];

const state = {
  mode: 'ai', // 'ai' | 'pvp' | 'team'
  soundEnabled: true,
  p1Name: 'Player 1',
  p2Name: 'Computer',
  maxWickets: 1,
  maxOvers: 0, // 0 = unlimited

  // Toss state
  p1TossCall: 'odd',
  p2TossCall: 'even',
  tossP1Num: null,
  tossP2Num: null,
  tossTurn: 1, // 1 or 2 for pvp/team
  tossWinner: null, // 1 or 2

  // Match state
  innings: 1,
  battingSide: 1, // 1 or 2
  bowlingSide: 2,
  runs: 0,
  wickets: 0,
  balls: 0,
  target: null,
  firstInningsScore: null,
  firstInningsWickets: null,
  firstInningsBalls: null,
  ballHistory: [],

  // Turn state for Pass & Play
  matchTurnStage: 'batter', // 'batter' | 'bowler'
  pendingBatNum: null,
  isAnimating: false,
};

// Audio Context (lazy init)
let audioCtx = null;
function playTone(freq, duration = 0.12, type = 'sine', gainVal = 0.12) {
  if (!state.soundEnabled) return;
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (_) {
    // Ignore audio errors if blocked
  }
}

function playSound(kind) {
  if (kind === 'pick') playTone(520, 0.08, 'triangle', 0.1);
  if (kind === 'run') {
    playTone(587, 0.1, 'sine', 0.1);
    setTimeout(() => playTone(784, 0.14, 'sine', 0.1), 70);
  }
  if (kind === 'boundary') {
    playTone(523, 0.1, 'triangle', 0.12);
    setTimeout(() => playTone(659, 0.1, 'triangle', 0.12), 80);
    setTimeout(() => playTone(784, 0.2, 'triangle', 0.14), 160);
  }
  if (kind === 'out') {
    playTone(220, 0.18, 'sawtooth', 0.12);
    setTimeout(() => playTone(150, 0.28, 'sawtooth', 0.14), 130);
  }
  if (kind === 'win') {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => playTone(f, 0.22, 'triangle', 0.13), i * 110);
    });
  }
}

// SVG Hand Renderer (exact countable fingers!)
function singleHandSVG(fingersUp, flip = false, color = '#38bdf8') {
  // fingersUp: 0..5
  // 1: index
  // 2: index + middle
  // 3: index + middle + ring
  // 4: index + middle + ring + pinky
  // 5: thumb + 4 fingers
  const showThumb = fingersUp === 5;
  const showIndex = fingersUp >= 1;
  const showMiddle = fingersUp >= 2;
  const showRing = fingersUp >= 3;
  const showPinky = fingersUp >= 4;

  const transform = flip ? 'scale(-1, 1) translate(-120, 0)' : '';
  const skin = '#fde68a';
  const stroke = '#f59e0b';

  return `
    <g transform="${transform}">
      <!-- Palm -->
      <rect x="30" y="58" width="58" height="50" rx="18" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>
      <!-- Wrist -->
      <rect x="42" y="100" width="34" height="16" rx="6" fill="${color}" opacity="0.85"/>

      <!-- Thumb -->
      ${showThumb
        ? `<rect x="10" y="54" width="26" height="15" rx="7.5" transform="rotate(-28 24 62)" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>`
        : `<rect x="24" y="68" width="22" height="14" rx="7" transform="rotate(15 35 75)" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>`
      }

      <!-- Index Finger -->
      ${showIndex
        ? `<rect x="33" y="14" width="12" height="48" rx="6" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>`
        : `<rect x="33" y="48" width="12" height="16" rx="6" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>`
      }

      <!-- Middle Finger -->
      ${showMiddle
        ? `<rect x="47" y="8" width="12" height="54" rx="6" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>`
        : `<rect x="47" y="48" width="12" height="16" rx="6" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>`
      }

      <!-- Ring Finger -->
      ${showRing
        ? `<rect x="61" y="14" width="12" height="48" rx="6" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>`
        : `<rect x="61" y="48" width="12" height="16" rx="6" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>`
      }

      <!-- Pinky Finger -->
      ${showPinky
        ? `<rect x="75" y="24" width="11" height="38" rx="5.5" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>`
        : `<rect x="75" y="48" width="11" height="16" rx="5.5" fill="${skin}" stroke="${stroke}" stroke-width="2.5"/>`
      }
    </g>
  `;
}

function renderHandSVG(num, side = 'left') {
  const color = side === 'left' ? '#38bdf8' : '#a855f7';
  const flip = side === 'right';

  if (num === null || num === undefined) {
    return `<svg viewBox="0 0 120 120" width="100%" height="100%">${singleHandSVG(0, flip, color)}</svg>`;
  }

  if (num <= 5) {
    return `<svg viewBox="0 0 120 120" width="100%" height="100%">${singleHandSVG(num, flip, color)}</svg>`;
  }

  // For 6 (5 + 1) or 10 (5 + 5), render two hands side-by-side so exact finger count is visible!
  const secondHand = num === 6 ? 1 : 5;
  return `
    <svg viewBox="0 0 240 120" width="100%" height="100%">
      <g transform="translate(0, 0)">${singleHandSVG(5, false, color)}</g>
      <g transform="translate(120, 0)">${singleHandSVG(secondHand, true, color)}</g>
    </svg>
  `;
}

// DOM Helpers
const $ = (id) => document.getElementById(id);

function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $(screenId).classList.add('active');
}

function buildNumberPad(containerId, onSelect) {
  const container = $(containerId);
  container.innerHTML = '';
  ALLOWED_NUMBERS.forEach((n) => {
    const btn = document.createElement('button');
    btn.className = `num-btn${n === 10 ? ' ten-btn' : ''}`;
    btn.innerHTML = `${n}<span class="mini-fingers">${n === 1 ? '1 finger' : `${n} fingers`}</span>`;
    btn.addEventListener('click', () => onSelect(n));
    container.appendChild(btn);
  });
}

// Setup Screen Logic
document.querySelectorAll('.mode-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.mode-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    state.mode = card.dataset.mode;

    if (state.mode === 'ai') {
      $('p1Name').value = 'Player 1';
      $('p2Name').value = 'Computer';
      $('wicketsSelect').value = '1';
    } else if (state.mode === 'pvp') {
      $('p1Name').value = 'Player 1';
      $('p2Name').value = 'Player 2';
      $('wicketsSelect').value = '1';
    } else {
      $('p1Name').value = 'Team Alpha';
      $('p2Name').value = 'Team Bravo';
      $('wicketsSelect').value = '3';
    }
  });
});

$('soundToggle').addEventListener('click', () => {
  state.soundEnabled = !state.soundEnabled;
  $('soundToggle').textContent = state.soundEnabled ? '🔊' : '🔇';
});

$('rulesBtn').addEventListener('click', () => $('rulesModal').classList.remove('hidden'));
$('closeRulesBtn').addEventListener('click', () => $('rulesModal').classList.add('hidden'));

$('newGameBtn').addEventListener('click', () => {
  $('modalOverlay').classList.add('hidden');
  $('newGameBtn').classList.add('hidden');
  showScreen('setupScreen');
});

$('startMatchBtn').addEventListener('click', () => {
  state.p1Name = $('p1Name').value.trim() || 'Player 1';
  state.p2Name = $('p2Name').value.trim() || (state.mode === 'ai' ? 'Computer' : 'Player 2');
  state.maxWickets = parseInt($('wicketsSelect').value, 10) || 1;
  state.maxOvers = parseInt($('oversSelect').value, 10) || 0;

  $('newGameBtn').classList.remove('hidden');
  startToss();
});

// ================= TOSS LOGIC =================
function startToss() {
  showScreen('tossScreen');
  $('tossCallStep').classList.remove('hidden');
  $('tossNumberStep').classList.add('hidden');
  $('tossRevealStep').classList.add('hidden');
  $('tossCallerPrompt').textContent = `${state.p1Name}, choose Odd or Even!`;
}

document.querySelectorAll('.choice-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    playSound('pick');
    state.p1TossCall = btn.dataset.call;
    state.p2TossCall = state.p1TossCall === 'odd' ? 'even' : 'odd';

    $('tossP1Label').textContent = state.p1Name;
    $('tossP2Label').textContent = state.p2Name;
    $('tossP1Call').textContent = state.p1TossCall.toUpperCase();
    $('tossP2Call').textContent = state.p2TossCall.toUpperCase();

    state.tossTurn = 1;
    state.tossP1Num = null;
    state.tossP2Num = null;

    $('tossCallStep').classList.add('hidden');
    $('tossNumberStep').classList.remove('hidden');
    $('tossPrivacyCover').classList.add('hidden');
    $('tossPickInstruction').textContent = `${state.p1Name}, put a number in between ODD OR EVEN!`;

    buildNumberPad('tossNumberPad', handleTossNumberPick);
  });
});

function handleTossNumberPick(num) {
  playSound('pick');
  if (state.mode === 'ai') {
    state.tossP1Num = num;
    state.tossP2Num = ALLOWED_NUMBERS[Math.floor(Math.random() * ALLOWED_NUMBERS.length)];
    revealTossHands();
    return;
  }

  // Pass & Play / Team mode
  if (state.tossTurn === 1) {
    state.tossP1Num = num;
    state.tossTurn = 2;
    $('tossPrivacyTitle').textContent = `Pass to ${state.p2Name}`;
    $('tossPrivacyDesc').textContent = `${state.p1Name} locked in their number. Tap below when ${state.p2Name} is ready.`;
    $('tossPrivacyCover').classList.remove('hidden');
  } else {
    state.tossP2Num = num;
    revealTossHands();
  }
}

$('tossRevealReadyBtn').addEventListener('click', () => {
  $('tossPrivacyCover').classList.add('hidden');
  $('tossPickInstruction').textContent = `${state.p2Name}, pick your toss number!`;
});

function revealTossHands() {
  $('tossNumberStep').classList.add('hidden');
  $('tossRevealStep').classList.remove('hidden');

  $('tossRevealP1Name').textContent = state.p1Name;
  $('tossRevealP2Name').textContent = state.p2Name;
  $('tossRevealP1Call').textContent = state.p1TossCall.toUpperCase();
  $('tossRevealP2Call').textContent = state.p2TossCall.toUpperCase();

  $('tossP1Hand').innerHTML = renderHandSVG(state.tossP1Num, 'left');
  $('tossP2Hand').innerHTML = renderHandSVG(state.tossP2Num, 'right');
  $('tossP1Num').textContent = state.tossP1Num;
  $('tossP2Num').textContent = state.tossP2Num;

  const total = state.tossP1Num + state.tossP2Num;
  const parity = total % 2 === 0 ? 'even' : 'odd';

  // Animate finger count up to total
  let current = 0;
  const totalEl = $('tossTotalCount');
  const stepMs = Math.max(35, Math.floor(450 / Math.max(total, 1)));
  const timer = setInterval(() => {
    current++;
    totalEl.textContent = current;
    if (current >= total) {
      clearInterval(timer);
      const badge = $('tossParityBadge');
      badge.textContent = parity.toUpperCase();
      badge.className = `parity-badge ${parity}`;
      showTossOutcome(parity);
    }
  }, stepMs);
}

function showTossOutcome(parity) {
  const p1Won = state.p1TossCall === parity;
  state.tossWinner = p1Won ? 1 : 2;
  const winnerName = p1Won ? state.p1Name : state.p2Name;

  $('tossWinnerHeading').textContent = `${winnerName} Wins the Toss!`;

  if (state.mode === 'ai' && state.tossWinner === 2) {
    // AI chooses randomly
    const aiChoice = Math.random() < 0.5 ? 'bat' : 'bowl';
    $('tossWinnerSub').textContent = `${state.p2Name} chose to ${aiChoice.toUpperCase()} first.`;
    $('batBowlButtons').classList.add('hidden');
    $('aiTossContinueBtn').classList.remove('hidden');
    $('aiTossContinueBtn').onclick = () => startMatch(aiChoice === 'bat' ? 2 : 1);
  } else {
    $('tossWinnerSub').textContent = `${winnerName}, choose to Bat or Bowl first:`;
    $('batBowlButtons').classList.remove('hidden');
    $('aiTossContinueBtn').classList.add('hidden');
  }
}

document.querySelectorAll('.action-card').forEach((btn) => {
  btn.addEventListener('click', () => {
    const choice = btn.dataset.choice; // 'bat' or 'bowl'
    const firstBatter = choice === 'bat' ? state.tossWinner : (state.tossWinner === 1 ? 2 : 1);
    startMatch(firstBatter);
  });
});

// ================= MATCH LOGIC =================
function startMatch(firstBattingSide) {
  state.innings = 1;
  state.battingSide = firstBattingSide;
  state.bowlingSide = firstBattingSide === 1 ? 2 : 1;
  state.target = null;
  state.firstInningsScore = null;
  state.firstInningsWickets = null;
  state.firstInningsBalls = null;

  initInnings();
  showScreen('matchScreen');
}

function initInnings() {
  state.runs = 0;
  state.wickets = 0;
  state.balls = 0;
  state.ballHistory = [];
  state.matchTurnStage = 'batter';
  state.pendingBatNum = null;
  state.isAnimating = false;

  $('matchBatHand').innerHTML = renderHandSVG(null, 'left');
  $('matchBowlHand').innerHTML = renderHandSVG(null, 'right');
  $('matchBatNum').textContent = '?';
  $('matchBowlNum').textContent = '?';

  const banner = $('ballOutcomeBanner');
  banner.className = 'outcome-banner';
  banner.textContent = 'Pick a number to play!';

  buildNumberPad('matchNumberPad', handleMatchNumberPick);
  updateScoreboard();
  prepareNextBallPrompt();
}

function getSideName(side) {
  return side === 1 ? state.p1Name : state.p2Name;
}

function formatOvers(balls) {
  const ov = Math.floor(balls / 6);
  const rem = balls % 6;
  return `${ov}.${rem}`;
}

function updateScoreboard() {
  $('battingTeamName').textContent = getSideName(state.battingSide);
  $('bowlingTeamName').textContent = getSideName(state.bowlingSide);
  $('duelBatName').textContent = getSideName(state.battingSide);
  $('duelBowlName').textContent = getSideName(state.bowlingSide);

  $('scoreRuns').textContent = state.runs;
  $('scoreWickets').textContent = state.wickets;
  $('scoreOvers').textContent = formatOvers(state.balls);
  $('maxWicketsDisplay').textContent = `Max Wickets: ${state.maxWickets}`;
  $('batterSlotText').textContent = `Batter #${Math.min(state.wickets + 1, state.maxWickets)}`;

  $('inningsBadge').textContent = state.innings === 1 ? '1ST INNINGS' : '2ND INNINGS';

  if (state.innings === 1) {
    $('targetBox').classList.add('hidden');
    $('firstInningsInfo').classList.remove('hidden');
    const rr = state.balls > 0 ? ((state.runs / state.balls) * 6).toFixed(2) : '0.00';
    $('runRateVal').textContent = rr;
    $('ballsInfoText').textContent = state.maxOvers > 0
      ? `Balls: ${state.balls}/${state.maxOvers * 6}`
      : `Balls: ${state.balls}`;
    $('prevInningsScore').textContent = 'Yet to bat';
  } else {
    $('targetBox').classList.remove('hidden');
    $('firstInningsInfo').classList.add('hidden');
    $('targetVal').textContent = state.target;
    const needed = Math.max(0, state.target - state.runs);
    if (state.maxOvers > 0) {
      const ballsLeft = state.maxOvers * 6 - state.balls;
      $('needText').textContent = `Need ${needed} in ${ballsLeft} balls`;
    } else {
      $('needText').textContent = `Need ${needed} more runs`;
    }
    $('prevInningsScore').textContent = `${state.firstInningsScore}/${state.firstInningsWickets} (${formatOvers(state.firstInningsBalls)})`;
  }

  // Ball history chips (last 10 balls)
  const histEl = $('ballHistory');
  histEl.innerHTML = '';
  state.ballHistory.slice(-10).forEach((item) => {
    const chip = document.createElement('div');
    chip.className = `ball-chip${item === 'W' ? ' out' : item >= 6 ? ' big' : ''}`;
    chip.textContent = item;
    histEl.appendChild(chip);
  });
}

function prepareNextBallPrompt() {
  $('matchPrivacyCover').classList.add('hidden');
  if (state.mode === 'ai') {
    const humanRole = state.battingSide === 1 ? 'Bat' : 'Bowl';
    $('matchTurnPrompt').textContent = `${state.p1Name} (${humanRole}), choose your number (1–6 or 10):`;
  } else {
    state.matchTurnStage = 'batter';
    $('matchTurnPrompt').textContent = `🏏 ${getSideName(state.battingSide)} (Batter), pick your number secretly:`;
  }
}

function pickAINumber(isAIBatting) {
  // Smart-ish AI: slight variety across 1-6 and 10
  const weights = isAIBatting
    ? [1, 2, 3, 4, 4, 5, 6, 6, 10, 10]
    : [1, 2, 3, 4, 5, 6, 6, 10, 10];
  return weights[Math.floor(Math.random() * weights.length)];
}

function handleMatchNumberPick(num) {
  if (state.isAnimating) return;
  playSound('pick');

  if (state.mode === 'ai') {
    const humanIsBatter = state.battingSide === 1;
    const batNum = humanIsBatter ? num : pickAINumber(true);
    const bowlNum = humanIsBatter ? pickAINumber(false) : num;
    resolveBall(batNum, bowlNum);
    return;
  }

  // Pass & Play / Team Mode
  if (state.matchTurnStage === 'batter') {
    state.pendingBatNum = num;
    state.matchTurnStage = 'bowler';
    $('matchPrivacyTitle').textContent = `Pass to ${getSideName(state.bowlingSide)} (Bowler)`;
    $('matchPrivacyDesc').textContent = `${getSideName(state.battingSide)} has locked in their shot. Tap below when ready to bowl.`;
    $('matchPrivacyCover').classList.remove('hidden');
  } else {
    const batNum = state.pendingBatNum;
    const bowlNum = num;
    resolveBall(batNum, bowlNum);
  }
}

$('matchRevealReadyBtn').addEventListener('click', () => {
  $('matchPrivacyCover').classList.add('hidden');
  $('matchTurnPrompt').textContent = `⚾ ${getSideName(state.bowlingSide)} (Bowler), pick your delivery (1–6 or 10):`;
});

function resolveBall(batNum, bowlNum) {
  state.isAnimating = true;
  state.balls += 1;

  $('matchBatHand').innerHTML = renderHandSVG(batNum, 'left');
  $('matchBowlHand').innerHTML = renderHandSVG(bowlNum, 'right');
  $('matchBatNum').textContent = batNum;
  $('matchBowlNum').textContent = bowlNum;

  const banner = $('ballOutcomeBanner');

  if (batNum === bowlNum) {
    // WICKET!
    state.wickets += 1;
    state.ballHistory.push('W');
    banner.className = 'outcome-banner wicket';
    banner.textContent = `OUT! Both picked ${batNum}! Wicket down!`;
    playSound('out');
  } else {
    state.runs += batNum;
    state.ballHistory.push(batNum);
    if (batNum >= 6) {
      banner.className = 'outcome-banner boundary';
      banner.textContent = batNum === 10 ? `MEGA 10! +10 Runs!` : `SIXER! +6 Runs!`;
      playSound('boundary');
    } else {
      banner.className = 'outcome-banner runs';
      banner.textContent = `+${batNum} ${batNum === 1 ? 'Run' : 'Runs'}!`;
      playSound('run');
    }
  }

  updateScoreboard();

  setTimeout(() => {
    state.isAnimating = false;
    checkInningsOrMatchEnd();
  }, 650);
}

function checkInningsOrMatchEnd() {
  const allOut = state.wickets >= state.maxWickets;
  const oversDone = state.maxOvers > 0 && state.balls >= state.maxOvers * 6;

  if (state.innings === 1) {
    if (allOut || oversDone) {
      state.firstInningsScore = state.runs;
      state.firstInningsWickets = state.wickets;
      state.firstInningsBalls = state.balls;
      state.target = state.runs + 1;
      showInningsBreakModal();
    } else {
      prepareNextBallPrompt();
    }
  } else {
    // 2nd Innings
    if (state.runs >= state.target) {
      const wicketsLeft = state.maxWickets - state.wickets;
      showMatchResultModal(
        getSideName(state.battingSide),
        `${getSideName(state.battingSide)} chased down ${state.target} and won by ${wicketsLeft} ${wicketsLeft === 1 ? 'wicket' : 'wickets'}!`
      );
    } else if (allOut || oversDone) {
      if (state.runs === state.firstInningsScore) {
        showMatchResultModal(null, `Both sides finished level on ${state.runs} runs! What a thriller!`);
      } else {
        const margin = state.firstInningsScore - state.runs;
        showMatchResultModal(
          getSideName(state.bowlingSide),
          `${getSideName(state.bowlingSide)} defended their total and won by ${margin} ${margin === 1 ? 'run' : 'runs'}!`
        );
      }
    } else {
      prepareNextBallPrompt();
    }
  }
}

function showInningsBreakModal() {
  $('modalEmoji').textContent = '🔄';
  $('modalTitle').textContent = 'End of 1st Innings!';
  $('modalDesc').textContent = `${getSideName(state.battingSide)} scored ${state.firstInningsScore}/${state.firstInningsWickets} in ${formatOvers(state.firstInningsBalls)} overs. ${getSideName(state.bowlingSide)} needs ${state.target} runs to win!`;

  $('modalStats').innerHTML = `
    <div class="stat-item"><strong>${state.firstInningsScore}/${state.firstInningsWickets}</strong><span>1st Innings Score</span></div>
    <div class="stat-item"><strong>${state.target}</strong><span>Target to Win</span></div>
  `;

  $('modalPrimaryBtn').textContent = 'Start 2nd Innings →';
  $('modalSecondaryBtn').classList.add('hidden');
  $('modalOverlay').classList.remove('hidden');

  $('modalPrimaryBtn').onclick = () => {
    $('modalOverlay').classList.add('hidden');
    state.innings = 2;
    const prevBat = state.battingSide;
    state.battingSide = state.bowlingSide;
    state.bowlingSide = prevBat;
    initInnings();
  };
}

function showMatchResultModal(winnerName, summaryText) {
  playSound('win');
  $('modalEmoji').textContent = winnerName ? '🏆' : '🤝';
  $('modalTitle').textContent = winnerName ? `${winnerName} Wins!` : 'Match Tied!';
  $('modalDesc').textContent = summaryText;

  $('modalStats').innerHTML = `
    <div class="stat-item">
      <strong>${state.firstInningsScore}/${state.firstInningsWickets}</strong>
      <span>${getSideName(state.bowlingSide)} (${formatOvers(state.firstInningsBalls)} ov)</span>
    </div>
    <div class="stat-item">
      <strong>${state.runs}/${state.wickets}</strong>
      <span>${getSideName(state.battingSide)} (${formatOvers(state.balls)} ov)</span>
    </div>
  `;

  $('modalPrimaryBtn').textContent = 'Play Rematch ↻';
  $('modalSecondaryBtn').classList.remove('hidden');
  $('modalOverlay').classList.remove('hidden');

  $('modalPrimaryBtn').onclick = () => {
    $('modalOverlay').classList.add('hidden');
    startToss();
  };

  $('modalSecondaryBtn').onclick = () => {
    $('modalOverlay').classList.add('hidden');
    $('newGameBtn').classList.add('hidden');
    showScreen('setupScreen');
  };
}

