
(() => {
    const $ = id => document.getElementById(id);

    const wheelSegments = [
        500, 600, 700, 800, 900, 1000,
        550, 650, 750, 850, "BANKRUPT", 400
    ];

    const players = Array.from({ length: 4 }, (_, i) => ({
        name: `Player ${i + 1}`,
        total: 0,
        round: 0
    }));

    let active = 0;
    let round = 1;
    let puzzleIndex = 0;
    let puzzle = window.PUZZLES[0];
    let guessed = new Set();
    let wheelValue = null;
    let spinning = false;
    let roundOver = false;
    let wheelRotation = 0;

    function normalize(text) {
        return text.toUpperCase()
            .replace(/[^A-Z ]/g, "")
            .replace(/\s+/g, " ")
            .trim();
    }

    function escapeHTML(text) {
        return text.replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[char]));
    }

    function message(text) {
        $("actionMessage").textContent = text;
    }

    function setStatus(text) {
        $("statusText").textContent = text;
    }

    function renderPlayers() {
        $("playersList").innerHTML = players.map((player, i) => `
            <div class="player-row ${i === active ? "active" : ""}">
                <div class="player-number">${i + 1}</div>
                <div class="player-name">${escapeHTML(player.name)}</div>
                <div class="player-score">
                    $${player.total.toLocaleString()}
                </div>
            </div>
        `).join("");

        $("currentPlayer").textContent = players[active].name;
        $("playerSelect").value = String(active);
    }

    function renderBoard() {
        const answer = normalize(puzzle.answer);

        $("puzzleBoard").innerHTML = [...answer].map(letter => {
            if (letter === " ") {
                return '<div class="tile space"></div>';
            }

            const shown = guessed.has(letter) || roundOver;

            return `
                <div class="tile ${shown ? "revealed" : "blank"}">
                    ${shown ? letter : ""}
                </div>
            `;
        }).join("");

        const letters = [...new Set(answer.replace(/ /g, ""))];

        const revealed = letters.filter(letter =>
            guessed.has(letter)
        ).length;

        $("puzzleProgress").textContent =
            `${revealed} / ${letters.length} LETTERS REVEALED`;

        $("categoryLabel").textContent =
            `CATEGORY: ${puzzle.category}`;

        $("roundLabel").textContent = `ROUND ${round}`;
    }

    function setControls() {
        const disabled = roundOver || spinning;

        $("spinButton").disabled = disabled;
        $("guessButton").disabled =
            disabled || wheelValue === null;

        $("letterInput").disabled =
            disabled || wheelValue === null;

        $("buyVowelButton").disabled =
            disabled ||
            wheelValue !== null ||
            players[active].round < 250;

        $("solveButton").disabled = disabled;
    }

    function nextPlayer() {
        active = (active + 1) % players.length;

        wheelValue = null;

        $("wheelResult").textContent = "Ready when you are";

        renderPlayers();
        setControls();

        $("turnInstruction").textContent =
            "Spin the wheel to begin.";

        message(`${players[active].name}'s turn.`);
    }

    function endTurn(reason) {
        wheelValue = null;
        $("wheelResult").textContent = reason;
        nextPlayer();
    }

    function loadPuzzle(index) {
        puzzleIndex = index;
        puzzle = window.PUZZLES[index];

        guessed = new Set();
        wheelValue = null;
        roundOver = false;

        $("puzzleSelect").value = String(index);

        renderBoard();
        setControls();

        setStatus("HOST: ROUND READY");

        $("turnInstruction").textContent =
            "Spin the wheel to begin.";

        $("wheelResult").textContent = "Ready when you are";

        message("New puzzle loaded. Good luck!");
    }

    function finishRound(winnerIndex) {
        roundOver = true;

        if (winnerIndex !== null) {
            players[winnerIndex].total +=
                players[winnerIndex].round;

            players[winnerIndex].round = 0;
        }

        renderBoard();
        renderPlayers();
        setControls();

        setStatus(
            winnerIndex === null
                ? "PUZZLE REVEALED"
                : "PUZZLE SOLVED!"
        );

        $("turnInstruction").textContent =
            winnerIndex === null
                ? "The answer has been revealed."
                : "Congratulations!";

        message(
            winnerIndex === null
                ? "Round ended by host."
                : `${players[winnerIndex].name} solved the puzzle!`
        );
    }

    function spin() {
        if (spinning || roundOver) return;

        spinning = true;
        setControls();

        setStatus("WHEEL SPINNING...");

        const index = Math.floor(
            Math.random() * wheelSegments.length
        );

        const result = wheelSegments[index];

        const finalAngle = 360 - (index * 30 + 15);

        const extraSpins = 360 * (5 + Math.floor(Math.random() * 3));

        wheelRotation += extraSpins + finalAngle;

        $("wheel").style.transform =
            `rotate(${wheelRotation}deg)`;

        $("wheelResult").textContent = "Spinning...";

        setTimeout(() => {
            spinning = false;

            if (result === "BANKRUPT") {
                players[active].round = 0;

                renderPlayers();

                wheelValue = null;

                $("wheelResult").textContent = "BANKRUPT!";

                setStatus("BANKRUPT - TURN OVER");

                setControls();

                setTimeout(() => {
                    if (!roundOver) nextPlayer();
                }, 1100);

                return;
            }

            wheelValue = result;

            $("wheelResult").textContent =
                `$${result.toLocaleString()}`;

            setStatus(`SPUN $${result.toLocaleString()}`);

            $("turnInstruction").textContent =
                "Guess a consonant.";

            setControls();

            $("letterInput").focus();

        }, 4100);
    }

    function guessLetter() {
        const letter = $("letterInput").value
            .toUpperCase()
            .trim();

        $("letterInput").value = "";

        if (!/^[A-Z]$/.test(letter)) {
            message("Enter one letter from A to Z.");
            return;
        }

        if ("AEIOU".includes(letter)) {
            message("You must buy vowels instead.");
            return;
        }

        if (guessed.has(letter)) {
            message(`${letter} has already been guessed.`);
            return;
        }

        guessed.add(letter);

        const answer = normalize(puzzle.answer);

        const hits = [...answer].filter(
            char => char === letter
        ).length;

        renderBoard();

        if (hits > 0) {
            const earnings = hits * wheelValue;

            players[active].round += earnings;

            renderPlayers();

            message(
                `${hits} ${letter}${hits === 1 ? "" : "s"}! ` +
                `You earned $${earnings.toLocaleString()}.`
            );

            wheelValue = null;

            $("turnInstruction").textContent =
                "Spin again or buy a vowel.";

        } else {
            message(`No ${letter}. Your turn is over.`);
            endTurn(`No ${letter} - next player`);
        }

        const allRevealed = [
            ...new Set(answer.replace(/ /g, ""))
        ].every(char => guessed.has(char));

        if (allRevealed) {
            finishRound(active);
            return;
        }

        setControls();
    }

    function buyVowel() {
        if (players[active].round < 250) {
            message("You need $250 to buy a vowel.");
            return;
        }

        const letter = prompt(
            "Which vowel would you like to buy? A, E, I, O, U",
            "A"
        );

        if (letter === null) return;

        const vowel = letter.toUpperCase().trim();

        if (!"AEIOU".includes(vowel) || vowel.length !== 1) {
            message("Choose A, E, I, O, or U.");
            return;
        }

        if (guessed.has(vowel)) {
            message(`${vowel} has already been guessed.`);
            return;
        }

        players[active].round -= 250;

        guessed.add(vowel);

        const answer = normalize(puzzle.answer);

        const hits = [...answer].filter(
            char => char === vowel
        ).length;

        renderBoard();
        renderPlayers();

        message(
            hits
                ? `${vowel} appears ${hits} time(s)!`
                : `No ${vowel}.`
        );

        if ([
            ...new Set(answer.replace(/ /g, ""))
        ].every(char => guessed.has(char))) {
            finishRound(active);
            return;
        }

        if (!hits) {
            endTurn(`No ${vowel} - next player`);
        }

        setControls();
    }

    function solve() {
        const attempt = normalize(
            $("solveInput").value
        );

        $("solveInput").value = "";

        if (!attempt) {
            message("Type your solution first.");
            return;
        }

        if (attempt === normalize(puzzle.answer)) {
            finishRound(active);
        } else {
            message("Incorrect! Your turn is over.");
            endTurn("Incorrect solve - next player");
        }
    }

    function nextRound() {
        round++;

        players.forEach(player => {
            player.round = 0;
        });

        const next =
            (puzzleIndex + 1) % window.PUZZLES.length;

        loadPuzzle(next);

        setStatus("HOST: NEW ROUND");
        renderPlayers();
    }

    function init() {
        $("puzzleSelect").innerHTML =
            window.PUZZLES.map((puzzle, index) => `
                <option value="${index}">
                    ${index + 1}. ${escapeHTML(puzzle.category)}
                    - ${escapeHTML(puzzle.answer)}
                </option>
            `).join("");

        $("spinButton").addEventListener("click", spin);

        $("guessButton").addEventListener(
            "click",
            guessLetter
        );

        $("letterInput").addEventListener("keydown", event => {
            if (event.key === "Enter") guessLetter();
        });

        $("buyVowelButton").addEventListener(
            "click",
            buyVowel
        );

        $("solveButton").addEventListener(
            "click",
            solve
        );

        $("solveInput").addEventListener("keydown", event => {
            if (event.key === "Enter") solve();
        });

        $("playerSelect").addEventListener("change", event => {
            active = Number(event.target.value);

            wheelValue = null;

            renderPlayers();
            setControls();

            $("turnInstruction").textContent =
                "Spin the wheel to begin.";
        });

        $("nextPlayerButton").addEventListener(
            "click",
            nextPlayer
        );

        $("newRoundButton").addEventListener(
            "click",
            nextRound
        );

        $("revealButton").addEventListener(
            "click",
            () => finishRound(null)
        );

        $("resetScoresButton").addEventListener("click", () => {
            if (confirm("Reset all player scores?")) {
                players.forEach(player => {
                    player.total = 0;
                    player.round = 0;
                });

                renderPlayers();
                message("All scores reset.");
            }
        });

        $("loadPuzzleButton").addEventListener(
            "click",
            () => loadPuzzle(
                Number($("puzzleSelect").value)
            )
        );

        renderPlayers();
        renderBoard();
        setControls();
    }

    init();
})();