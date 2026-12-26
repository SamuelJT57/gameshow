
/* ==========================================
   FAMILY FORTUNE
   Main game engine
========================================== */

const SUPABASE_URL = "https://xusawepscxedlcgyhxxl.supabase.co";
const SUPABASE_KEY = "sb_publishable_KViJ3k3TaYwH-K3QOoWejQ_Lb6Zhzhk";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const page = document.body.dataset.page;

let currentGame = null;
let currentUser = null;
let selectedLetter = "";
let subscription = null;
let wheelRotation = 0;
let recentPosition = -1;

const puzzles = [
  { category: "PHRASE", answer: "A WHOLE NEW WORLD" },
  { category: "FOOD AND DRINK", answer: "CHOCOLATE CHIP COOKIES" },
  { category: "PLACES", answer: "GRAND CANYON NATIONAL PARK" },
  { category: "PERSON", answer: "MICHAEL JORDAN" },
  { category: "THING", answer: "WIRELESS HEADPHONES" },
  { category: "PHRASE", answer: "BETTER LATE THAN NEVER" },
  { category: "FOOD AND DRINK", answer: "PEANUT BUTTER AND JELLY" },
  { category: "AROUND THE HOUSE", answer: "KITCHEN TABLE" },
  { category: "TITLE", answer: "THE LION KING" },
  { category: "PHRASE", answer: "THE EARLY BIRD GETS THE WORM" },
  { category: "PLACES", answer: "NEW YORK CITY" },
  { category: "THING", answer: "VIDEO GAME CONTROLLER" }
];

const wheelValues = [
  500, 600, 700, 800, 900, 1000,
  300, 400, 500, 600, 700, "BANKRUPT"
];

function byId(id) {
  return document.getElementById(id);
}

function setText(id, value) {
  const element = byId(id);
  if (element) element.textContent = value;
}

function showMessage(id, message) {
  setText(id, message);
}

/* ==========================================
   PUZZLE DISPLAY
========================================== */

function renderPuzzle(boardId, categoryId, game) {
  const board = byId(boardId);
  if (!board) return;

  if (!game || !game.puzzle_answer) {
    board.innerHTML =
      '<div class="waiting-message">WAITING FOR THE HOST</div>';
    if (categoryId) setText(categoryId, "WAITING FOR GAME");
    return;
  }

  if (categoryId) {
    setText(categoryId, game.puzzle_category || "PUZZLE");
  }

  const answer = game.puzzle_answer.toUpperCase();
  const revealed = game.revealed_positions || [];

  board.innerHTML = "";

  answer.split(" ").forEach((word, wordIndex, words) => {
    const wordElement = document.createElement("div");
    wordElement.className = "puzzle-word";

    [...word].forEach((character, charIndex) => {
      const position = answer.indexOf(word);
      let absolutePosition = 0;

      for (let i = 0; i < wordIndex; i++) {
        absolutePosition += words[i].length + 1;
      }

      absolutePosition += charIndex;

      const tile = document.createElement("div");

      if (/[A-Z0-9]/.test(character)) {
        tile.className = "tile";
        const isRevealed = revealed.includes(absolutePosition);

        if (isRevealed) {
          tile.textContent = character;
          if (absolutePosition === recentPosition) {
            tile.classList.add("recent-reveal");
          }
        } else {
          tile.classList.add("hidden-tile");
          tile.textContent = "";
        }

        if (page === "operator") {
          tile.addEventListener("click", () => {
            tile.classList.add("recent-reveal");
            setTimeout(() => {
              tile.classList.remove("recent-reveal");
            }, 450);
          });
        }
      } else {
        tile.className = "tile punctuation";
        tile.textContent = character;
      }

      wordElement.appendChild(tile);
    });

    board.appendChild(wordElement);
  });

  const letterCount = revealed.length;
  const totalLetters = answer.replace(/[^A-Z0-9]/g, "").length;

  if (page === "tv") {
    setText(
      "revealed-count",
      `${letterCount} / ${totalLetters} LETTERS REVEALED`
    );
  }
}

function renderPlayers(game, players) {
  const board = byId("player-scores");
  if (!board) return;

  board.innerHTML = "";

  if (!players || players.length === 0) {
    board.innerHTML =
      '<div class="waiting-message">Players will appear here</div>';
    return;
  }

  players.sort((a, b) => a.player_number - b.player_number);

  players.forEach(player => {
    const card = document.createElement("div");
    card.className = "player-card";

    if (player.player_number === game.current_player) {
      card.classList.add("active");
    }

    const name = document.createElement("span");
    name.textContent = player.player_name;

    const score = document.createElement("strong");
    score.textContent = Number(player.score).toLocaleString();

    card.appendChild(name);
    card.appendChild(score);
    board.appendChild(card);
  });

  const activePlayer = players.find(
    p => p.player_number === game.current_player
  );

  if (activePlayer) {
    setText("turn-banner", `IT'S ${activePlayer.player_name.toUpperCase()}'S TURN!`);
  }
}

/* ==========================================
   GAME SYNCHRONIZATION
========================================== */

async function loadGame(roomCode, displayMode) {
  const { data, error } = await db
    .from("games")
    .select("*")
    .eq("room_code", roomCode.toUpperCase())
    .maybeSingle();

  if (error || !data) {
    showMessage(
      displayMode === "operator" ? "operator-status" : "connection-status",
      "GAME NOT FOUND"
    );
    return;
  }

  currentGame = data;

  await refreshGame();

  setText("room-code", data.room_code);
  setText("connection-status", "CONNECTED");
  setText("operator-status", "CONNECTED TO GAME");

  if (subscription) {
    await db.removeChannel(subscription);
  }

  subscription = db
    .channel("family-fortune-" + data.id)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "games",
        filter: "id=eq." + data.id
      },
      payload => {
        if (payload.new && payload.new.id) {
          currentGame = payload.new;
          recentPosition = -1;
          refreshGame();
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "players",
        filter: "game_id=eq." + data.id
      },
      () => refreshGame()
    )
    .subscribe(status => {
      if (status === "SUBSCRIBED") {
        setText("connection-status", "LIVE");
        setText("operator-status", "CONNECTED - LIVE");
      }
    });
}

async function refreshGame() {
  if (!currentGame) return;

  const { data: players } = await db
    .from("players")
    .select("*")
    .eq("game_id", currentGame.id)
    .order("player_number");

  renderPuzzle("puzzle-board", "puzzle-category", currentGame);
  renderPuzzle("operator-board", "operator-category", currentGame);
  renderPlayers(currentGame, players || []);

  setText("round-number", currentGame.current_round || 1);
  setText("wheel-result", currentGame.wheel_value || "READY TO SPIN");

  if (currentGame.status === "ended") {
    setText("turn-banner", "THANK YOU FOR PLAYING FAMILY FORTUNE!");
  }

  if (page === "controller") {
    renderScoreControls(players || []);
    updateLetterStatus();
  }
}

/* ==========================================
   HOST LOGIN
========================================== */

async function initializeController() {
  const { data } = await db.auth.getSession();

  if (data.session) {
    currentUser = data.session.user;
    showHostPanel();
  }

  byId("login-form").addEventListener("submit", async event => {
    event.preventDefault();

    showMessage("login-message", "Signing in...");

    const email = byId("host-email").value.trim();
    const password = byId("host-password").value;

    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      showMessage("login-message", error.message);
      return;
    }

    currentUser = data.user;
    showHostPanel();
  });

  byId("logout-button").addEventListener("click", async () => {
    await db.auth.signOut();
    location.reload();
  });
}

function showHostPanel() {
  byId("login-panel").classList.add("hidden");
  byId("host-panel").classList.remove("hidden");

  const select = byId("puzzle-select");
  select.innerHTML = "";

  puzzles.forEach((puzzle, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = `${puzzle.category}: ${puzzle.answer}`;
    select.appendChild(option);
  });

  setupHostControls();
}

/* ==========================================
   CREATE GAME
========================================== */

function generateRoomCode() {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";

  for (let i = 0; i < 5; i++) {
    code += characters[Math.floor(Math.random() * characters.length)];
  }

  return code;
}

async function createGame() {
  if (!currentUser) return;

  const roomCode = generateRoomCode();

  const { data: game, error } = await db
    .from("games")
    .insert({
      room_code: roomCode,
      host_id: currentUser.id,
      status: "waiting",
      current_round: 1,
      current_player: 1,
      revealed_letters: [],
      revealed_positions: [],
      wheel_value: 0
    })
    .select()
    .single();

  if (error) {
    showMessage("host-status", error.message);
    return;
  }

  const names = [1, 2, 3, 4].map(number => ({
    game_id: game.id,
    player_number: number,
    player_name: byId("player" + number).value.trim() ||
      "Player " + number,
    score: 0
  }));

  const { error: playerError } = await db
    .from("players")
    .insert(names);

  if (playerError) {
    showMessage("host-status", playerError.message);
    return;
  }

  currentGame = game;

  byId("create-game-area").classList.add("hidden");
  byId("active-game-area").classList.remove("hidden");

  setText("host-room-code", roomCode);
  setText("host-status", "Game created successfully!");

  await loadGame(roomCode, "controller");
}

/* ==========================================
   HOST CONTROLS
========================================== */

function setupHostControls() {
  byId("create-game-button").addEventListener("click", createGame);

  byId("load-puzzle-button").addEventListener("click", async () => {
    if (!currentGame) return;

    const puzzle = puzzles[Number(byId("puzzle-select").value)];

    await updateGame({
      puzzle_category: puzzle.category,
      puzzle_answer: puzzle.answer,
      revealed_letters: [],
      revealed_positions: [],
      status: "playing"
    });

    selectedLetter = "";
    showMessage("host-status", "New puzzle loaded!");
  });

  byId("spin-button").addEventListener("click", spinWheel);

  byId("select-letter-button").addEventListener("click", () => {
    const letter = byId("letter-input").value.trim().toUpperCase();

    if (!/^[A-Z]$/.test(letter)) {
      showMessage("letter-status", "Enter one letter from A to Z.");
      return;
    }

    selectedLetter = letter;

    if (
      currentGame &&
      (currentGame.revealed_letters || []).includes(letter)
    ) {
      showMessage("letter-status", letter + " has already been revealed.");
      return;
    }

    showMessage("letter-status", "Selected letter: " + letter);
  });

  byId("reveal-next-button").addEventListener("click", revealNextLetter);
  byId("reveal-all-button").addEventListener("click", solvePuzzle);

  byId("next-player-button").addEventListener("click", nextPlayer);
  byId("next-round-button").addEventListener("click", nextRound);

  byId("copy-links-button").addEventListener("click", copyGameLinks);

  byId("end-game-button").addEventListener("click", async () => {
    if (!currentGame) return;

    if (!confirm("Are you sure you want to end this game?")) return;

    await updateGame({ status: "ended" });
    showMessage("host-status", "Game ended.");
  });
}

async function updateGame(changes) {
  if (!currentGame) return;

  const { data, error } = await db
    .from("games")
    .update(changes)
    .eq("id", currentGame.id)
    .select()
    .single();

  if (error) {
    showMessage("host-status", error.message);
    return;
  }

  currentGame = data;
  await refreshGame();
}

/* ==========================================
   LETTER REVEALS
========================================== */

function updateLetterStatus() {
  if (!currentGame || !byId("letter-status")) return;

  const answer = (currentGame.puzzle_answer || "").toUpperCase();
  const revealed = currentGame.revealed_positions || [];

  if (!selectedLetter) return;

  const positions = [];

  [...answer].forEach((character, index) => {
    if (character === selectedLetter) positions.push(index);
  });

  const remaining = positions.filter(
    position => !revealed.includes(position)
  );

  showMessage(
    "letter-status",
    `${selectedLetter}: ${remaining.length} occurrence(s) remaining.`
  );
}

async function revealNextLetter() {
  if (!currentGame || !currentGame.puzzle_answer) {
    showMessage("letter-status", "Load a puzzle first.");
    return;
  }

  if (!selectedLetter) {
    showMessage("letter-status", "Select a letter first.");
    return;
  }

  const answer = currentGame.puzzle_answer.toUpperCase();
  const revealed = [...(currentGame.revealed_positions || [])];
  const revealedLetters = [...(currentGame.revealed_letters || [])];

  const nextPosition = [...answer].findIndex((character, index) =>
    character === selectedLetter && !revealed.includes(index)
  );

  if (nextPosition === -1) {
    showMessage("letter-status", "No more " + selectedLetter + " letters!");
    return;
  }

  revealed.push(nextPosition);

  if (!revealedLetters.includes(selectedLetter)) {
    revealedLetters.push(selectedLetter);
  }

  recentPosition = nextPosition;

  await updateGame({
    revealed_positions: revealed,
    revealed_letters: revealedLetters
  });

  updateLetterStatus();
}

async function solvePuzzle() {
  if (!currentGame || !currentGame.puzzle_answer) return;

  if (!confirm("Reveal the entire puzzle?")) return;

  const answer = currentGame.puzzle_answer.toUpperCase();

  const positions = [...answer].map((character, index) => index)
    .filter(index => /[A-Z0-9]/.test(answer[index]));

  const letters = [...new Set(answer.match(/[A-Z]/g) || [])];

  await updateGame({
    revealed_positions: positions,
    revealed_letters: letters,
    status: "solved"
  });

  showMessage("host-status", "Puzzle solved!");
}

/* ==========================================
   WHEEL
========================================== */

async function spinWheel() {
  if (!currentGame) return;

  const result = wheelValues[
    Math.floor(Math.random() * wheelValues.length)
  ];

  const wheel = byId("wheel");

  if (wheel) {
    wheelRotation += 1440 + Math.floor(Math.random() * 360);
    wheel.style.transform = `rotate(${wheelRotation}deg)`;
  }

  setText("spin-output", "The wheel is spinning...");

  setTimeout(async () => {
    await updateGame({ wheel_value: result });
    setText("spin-output", result === "BANKRUPT"
      ? "BANKRUPT!"
      : "$" + result);
  }, 4100);
}

/* ==========================================
   PLAYER AND SCORE CONTROLS
========================================== */

async function nextPlayer() {
  if (!currentGame) return;

  const next = (Number(currentGame.current_player) % 4) + 1;

  await updateGame({ current_player: next });
}

async function nextRound() {
  if (!currentGame) return;

  await updateGame({
    current_round: Number(currentGame.current_round || 1) + 1,
    current_player: 1,
    wheel_value: 0,
    puzzle_answer: null,
    puzzle_category: null,
    revealed_letters: [],
    revealed_positions: [],
    status: "waiting"
  });

  showMessage("host-status", "New round started.");
}

async function changeScore(playerId, amount) {
  const { data: player, error: fetchError } = await db
    .from("players")
    .select("*")
    .eq("id", playerId)
    .single();

  if (fetchError || !player) return;

  const newScore = Math.max(0, Number(player.score) + amount);

  const { error } = await db
    .from("players")
    .update({ score: newScore })
    .eq("id", playerId);

  if (error) {
    showMessage("host-status", error.message);
  } else {
    await refreshGame();
  }
}

async function renderScoreControls(players) {
  const area = byId("score-controls");
  if (!area) return;

  area.innerHTML = "";

  players.forEach(player => {
    const row = document.createElement("div");
    row.className = "score-control";

    const name = document.createElement("strong");
    name.textContent = player.player_name + ": $" + player.score;

    const minus = document.createElement("button");
    minus.textContent = "- $100";
    minus.addEventListener("click", () =>
      changeScore(player.id, -100)
    );

    const plus = document.createElement("button");
    plus.textContent = "+ $100";
    plus.addEventListener("click", () =>
      changeScore(player.id, 100)
    );

    row.append(name, minus, plus);
    area.appendChild(row);
  });
}

/* ==========================================
   SHARE GAME LINKS
========================================== */

async function copyGameLinks() {
  if (!currentGame) return;

  const base = location.href.split("?")[0]
    .replace("controller.html", "");

  const tv = base + "index.html?room=" + currentGame.room_code;
  const operator = base + "operator.html?room=" + currentGame.room_code;

  const message =
    "FAMILY FORTUNE GAME LINKS\n\n" +
    "TV DISPLAY:\n" + tv + "\n\n" +
    "LETTER OPERATOR:\n" + operator;

  try {
    await navigator.clipboard.writeText(message);
    showMessage("host-status", "Game links copied!");
  } catch (error) {
    showMessage("host-status", message);
  }
}

/* ==========================================
   OPERATOR SCREEN
========================================== */

function initializeOperator() {
  const params = new URLSearchParams(location.search);
  const room = params.get("room");

  if (room) {
    byId("operator-room").value = room.toUpperCase();
    loadGame(room, "operator");
  }

  byId("operator-join-button").addEventListener("click", () => {
    const code = byId("operator-room").value.trim();
    if (!code) return;

    history.replaceState(
      {},
      "",
      location.pathname + "?room=" + code.toUpperCase()
    );

    loadGame(code, "operator");
  });
}

/* ==========================================
   START APPLICATION
========================================== */

if (page === "tv") {
  const params = new URLSearchParams(location.search);
  const room = params.get("room");

  if (room) {
    loadGame(room, "tv");
  } else {
    setText("connection-status", "ENTER ROOM LINK");
  }
}

if (page === "controller") {
  initializeController();
}

if (page === "operator") {
  initializeOperator();
}