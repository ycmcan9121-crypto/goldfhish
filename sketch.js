/* ====== GLOBAL ====== */
let player, allies = [], enemies = [];
let floor = 1, score = 0, gameOver = false;
let attackEffects = [], projectiles = [];
let attackCount = 0, specialReady = false;
let lastHeal = 0, showClear = false, clearTimer = 0;
let gameStarted = false, keys = {}, attackSound;

const characters = ["기사", "닌자", "스나이퍼", "마법사"];
const colors = { 기사: "red", 닌자: "blue", 스나이퍼: "green", 마법사: "yellow" };

/* ====== SETUP ====== */
function preload() {
  attackSound = new p5.Oscillator("square");
}
function setup() {
  let cnv = createCanvas(800, 500);
  cnv.parent("game-container");
  textAlign(CENTER, CENTER);
  noLoop();
  attackSound.start(); attackSound.amp(0);
  chooseCharacter();
}
function chooseCharacter() {
  let choice = prompt("캐릭터 선택: 기사 / 닌자 / 스나이퍼 / 마법사");
  if (!characters.includes(choice)) choice = "기사";
  initGame(choice);
}
function initGame(choice) {
  player = new Character(choice, width / 2, height - 60, true);
  let remain = characters.filter(c => c !== choice);
  allies = remain.map((t, i) => new Character(t, 200 + i * 180, height - 60, false));
  floor = 1; score = 0; enemies = []; projectiles = [];
  gameOver = false; attackCount = 0; specialReady = false;
  lastHeal = millis(); gameStarted = true;
  spawnEnemies(floor); loop();
}

/* ====== MAIN LOOP ====== */
function draw() {
  background(70);
  if (!gameStarted) return;
  if (gameOver) { fill("red"); textSize(40); text("GAME OVER", width / 2, height / 2); noLoop(); return; }
  drawUI();

  // heal
  if (millis() - lastHeal > 2500) {
    [player, ...allies].forEach(c => { if (!c.isDead) c.hp = min(c.maxHP, c.hp + 400); });
    lastHeal = millis();
  }

  // update all
  player.update(); player.display();
  allies.forEach(a => { a.aiBehavior(); a.update(); a.display(); });
  enemies.forEach(e => { e.update(); e.display(); });
  projectiles.forEach(p => { p.update(); p.display(); });
  projectiles = projectiles.filter(p => p.active);
  attackEffects.forEach(e => { e.update(); e.display(); });
  attackEffects = attackEffects.filter(e => e.life > 0);

  if (showClear) {
    fill("lime"); textSize(60); text("CLEAR", width / 2, height / 2);
    clearTimer--; if (clearTimer <= 0) { showClear = false; spawnEnemies(floor); }
    return;
  }

  checkCollisions(); checkStageProgress();
}

/* ====== UI ====== */
function drawUI() {
  fill(255); textSize(16);
  text(`Floor: ${floor}/99`, 100, 20);
  text(`Score: ${score}`, 700, 20);
  text(`특수공격: ${specialReady ? "READY" : attackCount + "/8"}`, 400, 20);
}

/* ====== INPUT ====== */
function keyPressed() {
  keys[keyCode] = true;
  if (keyCode === ENTER && specialReady && !player.isDead) {
    player.specialAttack(); specialReady = false; attackCount = 0;
  }
}
function keyReleased() { keys[keyCode] = false; }
function mousePressed() { if (player && !player.isDead) player.attack(); }

/* ====== CHARACTER ====== */
class Character {
  constructor(type, x, y, isPlayer) {
    this.type = type; this.x = x; this.y = y; this.isPlayer = isPlayer;
    this.hp = 10000; this.maxHP = 10000;
    this.vy = 0; this.isDead = false; this.respawnTimer = 0;
    this.speed = 6; this.attackMotion = 0;
  }

  display() {
    if (this.isDead) return;
    push(); translate(this.x, this.y - 40);
    if (this.attackMotion > 0) { scale(1.25); this.attackMotion--; }
    fill(colors[this.type]); rect(-20, 0, 40, 40); pop();
    fill("white"); rect(this.x - 25, this.y - 50, 50, 5);
    fill("lime"); rect(this.x - 25, this.y - 50, (this.hp / this.maxHP) * 50, 5);
  }

  update() {
    if (this.isDead) {
      this.respawnTimer--;
      if (this.respawnTimer <= 0) { this.isDead = false; this.hp = this.maxHP / 2; }
      return;
    }
    this.vy += 1; this.y += this.vy;
    if (this.y > height - 60) { this.y = height - 60; this.vy = 0; }

    if (this.isPlayer) {
      if (keys[LEFT_ARROW]) this.x -= this.speed;
      if (keys[RIGHT_ARROW]) this.x += this.speed;
      if (keys[UP_ARROW]) this.y -= this.speed;
      if (keys[DOWN_ARROW]) this.y += this.speed;
      if (keys[32] && this.vy === 0) this.vy = -22;
    }

    this.hp = constrain(this.hp, 0, this.maxHP);
    if (this.hp <= 0 && !this.isDead) { this.isDead = true; this.respawnTimer = 7 * 60; }
  }

  aiBehavior() {
    if (this.isDead) return;
    let t = this.findNearestEnemy(); if (!t) return;
    let d = dist(this.x, this.y, t.x, t.y);

    // 이동 패턴: 원거리/근거리 구분
    let preferred = (this.type === "기사" ? 60 : (this.type === "닌자" ? 150 : (this.type === "마법사" ? 200 : 300)));
    if (d > preferred + 10) this.x += (t.x - this.x) * 0.05;
    else if (d < preferred - 10) this.x -= (t.x - this.x) * 0.03;
    if (frameCount % 40 === 0) this.attack();
  }

  findNearestEnemy() {
    let min = Infinity, n = null;
    for (let e of enemies) { if (e.hp > 0) {
      let d = dist(this.x, this.y, e.x, e.y);
      if (d < min) { min = d; n = e; }
    }}
    return n;
  }

  attack() {
    if (this.isDead) return;
    this.attackMotion = 6; playAttackSound();
    if (this.type === "기사") {
      attackEffects.push(new AttackEffect(this.x, this.y - 20, "red", 60));
      enemies.forEach(e => { if (dist(this.x, this.y, e.x, e.y) < 80) { e.hp -= 300; addScore(e); }});
    } else if (this.type === "닌자") {
      projectiles.push(new Projectile(this.x, this.y - 20, "blue", 10, 0, 20, "shuriken"));
    } else if (this.type === "스나이퍼") {
      projectiles.push(new Projectile(this.x, this.y - 20, "green", 18, 0, 25, "bullet"));
    } else if (this.type === "마법사") {
      projectiles.push(new Projectile(this.x, this.y - 100, "yellow", 0, 12, 25, "lightning"));
    }
  }

  specialAttack() {
    this.attackMotion = 12; playAttackSound(200);
    attackEffects.push(new AttackEffect(this.x, this.y - 30, "gold", 120));
    enemies.forEach(e => { if (dist(this.x, this.y, e.x, e.y) < 150) e.hp -= 1500; });
  }
}

/* ====== PROJECTILE ====== */
class Projectile {
  constructor(x, y, c, vx, vy, dmg, type) {
    this.x = x; this.y = y; this.c = c; this.vx = vx; this.vy = vy;
    this.damage = dmg; this.type = type; this.active = true;
  }
  update() {
    this.x += this.vx; this.y += this.vy;
    for (let e of enemies) {
      if (e.hp > 0 && dist(this.x, this.y, e.x, e.y) < 30) {
        e.hp -= this.damage * 10; addScore(e); this.active = false; break;
      }
    }
    if (this.x < 0 || this.x > width || this.y > height) this.active = false;
  }
  display() {
    stroke(this.c); fill(this.c);
    if (this.type === "shuriken") triangle(this.x, this.y - 5, this.x - 5, this.y + 5, this.x + 5, this.y + 5);
    else if (this.type === "bullet") rect(this.x - 2, this.y - 2, 4, 8);
    else if (this.type === "lightning") line(this.x, this.y, this.x, this.y + 100);
  }
}

/* ====== ENEMY ====== */
class Enemy {
  constructor(x, y, speed) { this.x = x; this.y = y; this.hp = 1000; this.speed = speed; this.t = 0; }
  update() {
    if (this.hp <= 0) return;
    let tg = [player, ...allies].filter(t => !t.isDead);
    if (!tg.length) return;
    let target = this.findNearest(tg);
    let d = dist(this.x, this.y, target.x, target.y);
    if (d > 40) this.x += (target.x - this.x) * 0.03 * this.speed;
    else { this.t++; if (this.t > 60) { target.hp -= 400; this.t = 0; } }
  }
  findNearest(list) {
    let n = null, m = Infinity;
    for (let t of list) { let d = dist(this.x, this.y, t.x, t.y); if (d < m) { m = d; n = t; } }
    return n;
  }
  display() {
    if (this.hp <= 0) return;
    fill("orange");
    triangle(this.x, this.y - 35, this.x - 20, this.y + 15, this.x + 20, this.y + 15);
    fill("red");
    rect(this.x - 15, this.y + 20, 30 * (this.hp / 1000), 3);
  }
}

/* ====== EFFECTS ====== */
class AttackEffect {
  constructor(x, y, c, r = 40) { this.x = x; this.y = y; this.c = c; this.r = r; this.life = 15; }
  update() { this.life--; }
  display() { noFill(); stroke(this.c); ellipse(this.x, this.y, this.r); }
}
function playAttackSound(freq = 300) {
  attackSound.freq(freq); attackSound.amp(0.3, 0.05);
  setTimeout(() => attackSound.amp(0, 0.1), 100);
}
function addScore(e) {
  attackCount++; if (attackCount >= 8) specialReady = true;
  if (e.hp <= 0) score += 10;
}

/* ====== SPAWN & STATE ====== */
function spawnEnemies(level) {
  if (typeof level !== "number" || isNaN(level)) level = 1;
  enemies = [];
  // 🔹 경찰 수를 훨씬 늘림 (1.8배)
  let num = Math.max(5, Math.floor((5 + level) * 1.8));
  let spd = 1 + level * 0.05;
  for (let i = 0; i < num; i++) enemies.push(new Enemy(random(50, 750), height - 60, spd));
}
function checkCollisions() { enemies = enemies.filter(e => e.hp > 0); }
function checkStageProgress() {
  if ([player, ...allies].every(c => c.isDead)) gameOver = true;
  if (enemies.length === 0 && !gameOver && !showClear) {
    floor++;
    if (floor > 99) { background("green"); textSize(40); text("YOU ESCAPED!", width / 2, height / 2); noLoop(); }
    else { showClear = true; clearTimer = 60; }
  }
}
