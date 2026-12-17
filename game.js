(() => {
  "use strict";

  // -------------------------------------------------------
  // SNIPER TANK - arcade 3D battlefield
  // Three.js r128 required by index.html
  // -------------------------------------------------------

  const $ = id => document.getElementById(id);

  const ui = {
    menu: $("menu"),
    hud: $("hud"),
    pause: $("pauseMenu"),
    end: $("endMenu"),
    loading: $("loading"),
    start: $("startButton"),
    resume: $("resumeButton"),
    restart: $("restartButton"),
    endRestart: $("endRestartButton"),
    next: $("nextButton"),
    mode: $("modeText"),
    ammo: $("ammoCount"),
    ammoType: $("ammoType"),
    reload: $("reloadText"),
    health: $("healthText"),
    armor: $("armorText"),
    healthBar: $("healthBar"),
    armorBar: $("armorBar"),
    speed: $("speedText"),
    score: $("score"),
    wave: $("waveNumber"),
    objective: $("objectiveText"),
    objectiveCount: $("objectiveCount"),
    notification: $("notification"),
    scope: $("scope"),
    crosshair: $("crosshair"),
    damage: $("damageOverlay"),
    range: $("rangeText"),
    finalScore: $("finalScore"),
    endTitle: $("endTitle"),
    endMessage: $("endMessage"),
    endEyebrow: $("endEyebrow"),
    minimap: $("minimap")
  };

  let scene, camera, renderer, clock;
  let terrain, tank, turret, barrel, sniper, sniperRifle;
  let player, enemies = [], projectiles = [], effects = [], scenery = [];
  let keys = {};
  let mode = "tank";
  let running = false;
  let paused = false;
  let gameEnded = false;
  let scoped = false;
  let mouseLocked = false;
  let mouseX = 0;
  let mouseY = 0;
  let yaw = 0;
  let pitch = 0;
  let turretYaw = 0;
  let cameraShake = 0;
  let recoil = 0;
  let cannonAmmo = 12;
  let sniperAmmo = 8;
  let cannonReload = 0;
  let sniperReload = 0;
  let fireCooldown = 0;
  let switchAnimation = 0;
  let score = 0;
  let wave = 1;
  let kills = 0;
  let missionKills = 5;
  let missionComplete = false;
  let elapsed = 0;
  let volume = 0.35;
  let audioContext = null;
  let audioEnabled = true;
  let lastDamageTime = 0;
  let enemySpawnTimer = 0;
  let currentMission = 1;
  let playerSpeed = 0;
  let gameStarted = false;

  const WORLD = 230;
  const UP = new THREE.Vector3(0, 1, 0);
  const raycaster = new THREE.Raycaster();

  function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9aa99c);
    scene.fog = new THREE.FogExp2(0x9aa99c, 0.0034);

    camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 700);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.domElement.id = "world";
    $("game").insertBefore(renderer.domElement, $("game").firstChild);

    clock = new THREE.Clock();

    const hemi = new THREE.HemisphereLight(0xdce6dc, 0x49533c, 1.05);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffedca, 1.45);
    sun.position.set(-75, 110, 45);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -125;
    sun.shadow.camera.right = 125;
    sun.shadow.camera.top = 125;
    sun.shadow.camera.bottom = -125;
    sun.shadow.bias = -0.0003;
    scene.add(sun);

    buildTerrain();
    buildScenery();
    buildTank();
    buildEnemies(7);
    buildMissionBase();
    createSky();

    player = {
      health: 100,
      armor: 100,
      position: tank.position,
      velocity: 0,
      alive: true
    };

    bindEvents();
    updateHUD();
    ui.loading.classList.add("hidden");
    animate();
  }

  // -------------------- WORLD --------------------

  function groundHeight(x, z) {
    return (
      Math.sin(x * 0.035) * 2.2 +
      Math.cos(z * 0.028) * 2.8 +
      Math.sin((x + z) * 0.018) * 3.1 +
      Math.cos((x - z) * 0.052) * 0.7
    );
  }

  function buildTerrain() {
    const size = 240;
    const segments = 115;
    const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position;
    const colors = [];

    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const y = groundHeight(x, z);
      positions.setY(i, y);

      const variation = Math.random() * 0.08;
      const shade = 0.82 + variation + Math.max(0, y) * 0.008;
      colors.push(0.25 * shade, 0.31 * shade, 0.19 * shade);
    }

    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1
    });

    terrain = new THREE.Mesh(geometry, material);
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Dirt roads
    for (let i = 0; i < 3; i++) {
      const road = new THREE.Mesh(
        new THREE.PlaneGeometry(8 + i, 240),
        new THREE.MeshStandardMaterial({ color: 0x77705a, roughness: 1 })
      );
      road.rotation.x = -Math.PI / 2;
      road.position.set(-55 + i * 55, 0.08, 0);
      road.receiveShadow = true;
      scene.add(road);
    }

    // Road markings
    for (let z = -105; z < 110; z += 15) {
      const mark = new THREE.Mesh(
        new THREE.BoxGeometry(.22, .035, 5),
        new THREE.MeshBasicMaterial({ color: 0xb5a984 })
      );
      mark.position.set(-55, groundHeight(-55, z) + .14, z);
      scene.add(mark);
    }
  }

  function buildScenery() {
    // Trees
    for (let i = 0; i < 100; i++) {
      const x = (Math.random() - .5) * 205;
      const z = (Math.random() - .5) * 205;

      if (Math.abs(x) < 15 && Math.abs(z) < 20) continue;

      const group = new THREE.Group();
      const y = groundHeight(x, z);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(.25, .4, 2.7, 7),
        new THREE.MeshStandardMaterial({ color: 0x514333 })
      );
      trunk.position.y = 1.35;
      trunk.castShadow = true;
      group.add(trunk);

      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(1.8 + Math.random(), 4 + Math.random() * 2, 7),
        new THREE.MeshStandardMaterial({ color: 0x30452b, roughness: 1 })
      );
      crown.position.y = 4;
      crown.castShadow = true;
      group.add(crown);

      group.position.set(x, y, z);
      group.rotation.y = Math.random() * 6;
      group.userData.kind = "tree";
      group.userData.health = 2;
      scene.add(group);
      scenery.push(group);
    }

    // Rocks
    for (let i = 0; i < 65; i++) {
      const x = (Math.random() - .5) * 205;
      const z = (Math.random() - .5) * 205;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(.7 + Math.random() * 1.6, 0),
        new THREE.MeshStandardMaterial({ color: 0x686c5b, roughness: 1 })
      );
      rock.position.set(x, groundHeight(x, z) + .5, z);
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      rock.scale.y = .6;
      rock.castShadow = true;
      rock.receiveShadow = true;
      rock.userData.kind = "rock";
      rock.userData.health = 2;
      scene.add(rock);
      scenery.push(rock);
    }

    // Ruined buildings
    for (let i = 0; i < 10; i++) {
      const x = (Math.random() - .5) * 170;
      const z = (Math.random() - .5) * 170;
      if (Math.abs(x) < 28 && Math.abs(z) < 28) continue;
      createRuin(x, z);
    }

    // Trenches
    for (let i = 0; i < 5; i++) {
      const trench = new THREE.Mesh(
        new THREE.BoxGeometry(13, 1.4, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x494a3b })
      );
      const x = -85 + i * 37;
      const z = 45 + Math.sin(i) * 18;
      trench.position.set(x, groundHeight(x, z) - .3, z);
      trench.rotation.y = .25;
      trench.receiveShadow = true;
      scene.add(trench);
    }

    // Bridge over a dry ravine
    const bridge = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(18, .7, 9),
      new THREE.MeshStandardMaterial({ color: 0x666052 })
    );
    deck.position.y = 1.2;
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridge.add(deck);

    for (let x of [-7, 7]) {
      for (let z of [-3.8, 3.8]) {
        const support = new THREE.Mesh(
          new THREE.BoxGeometry(.8, 3, .8),
          new THREE.MeshStandardMaterial({ color: 0x565447 })
        );
        support.position.set(x, -.6, z);
        bridge.add(support);
      }
    }
    bridge.position.set(48, groundHeight(48, -38), -38);
    scene.add(bridge);
  }

  function createRuin(x, z) {
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({
      color: 0x777568,
      roughness: 1
    });

    for (let i = 0; i < 4; i++) {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(5, 3 + Math.random() * 2, .5),
        material
      );
      wall.position.set((i % 2) * 3 - 1.5, 1.3, (i < 2 ? -2 : 2));
      wall.rotation.y = i * Math.PI / 2;
      wall.rotation.z = (Math.random() - .5) * .12;
      wall.castShadow = true;
      group.add(wall);
    }

    group.position.set(x, groundHeight(x, z), z);
    group.userData.kind = "building";
    group.userData.health = 3;
    group.userData.destructible = true;
    scene.add(group);
    scenery.push(group);
  }

  function createSky() {
    const cloudMaterial = new THREE.MeshStandardMaterial({
      color: 0xe1e4dc,
      transparent: true,
      opacity: .65,
      roughness: 1
    });

    for (let i = 0; i < 25; i++) {
      const cloud = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(3 + Math.random() * 3, 8, 6),
          cloudMaterial
        );
        puff.position.set(j * 3, Math.random() * 1.5, Math.random() * 2);
        puff.scale.y = .45;
        cloud.add(puff);
      }
      cloud.position.set(
        (Math.random() - .5) * 230,
        32 + Math.random() * 15,
        (Math.random() - .5) * 230
      );
      cloud.userData.drift = .2 + Math.random() * .3;
      scene.add(cloud);
      scenery.push(cloud);
    }
  }

  // -------------------- PLAYER TANK --------------------

  function buildTank() {
    tank = new THREE.Group();

    const darkMetal = new THREE.MeshStandardMaterial({
      color: 0x333c2d,
      metalness: .35,
      roughness: .75
    });

    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x68734c,
      metalness: .3,
      roughness: .68
    });

    const detailMaterial = new THREE.MeshStandardMaterial({
      color: 0x252d23,
      metalness: .45,
      roughness: .55
    });

    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.35, 6.8),
      bodyMaterial
    );
    hull.position.y = 1.45;
    hull.castShadow = true;
    hull.receiveShadow = true;
    tank.add(hull);

    const front = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, .65, 1.5),
      bodyMaterial
    );
    front.position.set(0, 1.9, -3.25);
    front.rotation.x = -.15;
    front.castShadow = true;
    tank.add(front);

    // Tracks
    for (const side of [-1, 1]) {
      const track = new THREE.Mesh(
        new THREE.BoxGeometry(.85, 1.45, 7.4),
        detailMaterial
      );
      track.position.set(side * 2.45, 1.05, 0);
      track.castShadow = true;
      tank.add(track);

      for (let i = 0; i < 6; i++) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(.55, .55, .95, 12),
          new THREE.MeshStandardMaterial({ color: 0x20251f, metalness: .4 })
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 2.48, .85, -2.7 + i * 1.08);
        wheel.castShadow = true;
        tank.add(wheel);
      }

      const trackTop = new THREE.Mesh(
        new THREE.BoxGeometry(.9, .14, 7.5),
        new THREE.MeshStandardMaterial({ color: 0x171c18 })
      );
      trackTop.position.set(side * 2.48, 1.8, 0);
      tank.add(trackTop);
    }

    // Turret pivot
    turret = new THREE.Group();
    turret.position.set(0, 2.25, -.35);
    tank.add(turret);

    const turretBody = new THREE.Mesh(
      new THREE.CylinderGeometry(1.65, 1.85, .9, 8),
      bodyMaterial
    );
    turretBody.position.y = .45;
    turretBody.castShadow = true;
    turret.add(turretBody);

    const turretTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, .65, 2.6),
      bodyMaterial
    );
    turretTop.position.set(0, .95, .1);
    turretTop.castShadow = true;
    turret.add(turretTop);

    // Cannon barrel
    barrel = new THREE.Group();
    barrel.position.set(0, .9, -1.25);
    turret.add(barrel);

    const cannon = new THREE.Mesh(
      new THREE.CylinderGeometry(.22, .3, 4.3, 12),
      darkMetal
    );
    cannon.rotation.x = Math.PI / 2;
    cannon.position.z = -2.1;
    cannon.castShadow = true;
    barrel.add(cannon);

    const muzzle = new THREE.Mesh(
      new THREE.CylinderGeometry(.29, .29, .32, 12),
      detailMaterial
    );
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.z = -4.2;
    barrel.add(muzzle);

    const hatch = new THREE.Mesh(
      new THREE.CylinderGeometry(.55, .6, .2, 12),
      detailMaterial
    );
    hatch.position.set(0, 1.35, .6);
    turret.add(hatch);

    // Visible seated sniper
    sniper = new THREE.Group();
    sniper.position.set(0, 1.48, .85);
    turret.add(sniper);

    const uniform = new THREE.MeshStandardMaterial({ color: 0x424c35 });
    const helmetMaterial = new THREE.MeshStandardMaterial({ color: 0x30382b });
    const skin = new THREE.MeshStandardMaterial({ color: 0xb18b6a });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(.65, .85, .4), uniform);
    torso.position.y = .55;
    torso.castShadow = true;
    sniper.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(.25, 12, 10), skin);
    head.position.set(0, 1.15, -.03);
    head.castShadow = true;
    sniper.add(head);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(.29, 12, 8), helmetMaterial);
    helmet.scale.y = .6;
    helmet.position.set(0, 1.28, -.03);
    sniper.add(helmet);

    const legs = new THREE.Mesh(new THREE.BoxGeometry(.7, .35, .6), uniform);
    legs.position.set(0, .08, .25);
    sniper.add(legs);

    sniperRifle = new THREE.Group();
    sniperRifle.position.set(.32, .78, -.15);
    sniper.add(sniperRifle);

    const rifleBody = new THREE.Mesh(
      new THREE.BoxGeometry(.13, .13, 1.8),
      detailMaterial
    );
    rifleBody.position.z = -.7;
    sniperRifle.add(rifleBody);

    const scope = new THREE.Mesh(
      new THREE.CylinderGeometry(.09, .09, .35, 8),
      new THREE.MeshStandardMaterial({ color: 0x111813, metalness: .6 })
    );
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, .13, -.65);
    sniperRifle.add(scope);

    tank.position.set(0, groundHeight(0, 0), 0);
    scene.add(tank);
  }

  // -------------------- ENEMIES --------------------

  function buildEnemies(count) {
    for (let i = 0; i < count; i++) spawnEnemy(i);
  }

  function spawnEnemy(index) {
    const angle = Math.random() * Math.PI * 2;
    const distance = 45 + Math.random() * 75;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const type = index % 4 === 0 ? "sniper" : index % 3 === 0 ? "vehicle" : "tank";
    createEnemy(x, z, type);
  }

  function createEnemy(x, z, type = "tank") {
    const group = new THREE.Group();
    const enemyColor = type === "sniper" ? 0x8c5144 : 0x745044;
    const material = new THREE.MeshStandardMaterial({
      color: enemyColor,
      metalness: .25,
      roughness: .8
    });

    if (type === "sniper") {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(.65, 1.1, .45),
        material
      );
      body.position.y = .85;
      group.add(body);

      const head = new THREE.Mesh(
        new THREE.SphereGeometry(.27, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xb18b6a })
      );
      head.position.y = 1.55;
      group.add(head);

      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(.3, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x453d32 })
      );
      helmet.scale.y = .55;
      helmet.position.y = 1.68;
      group.add(helmet);

      group.userData.health = 2;
      group.userData.maxHealth = 2;
      group.userData.radius = 1;
    } else {
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(type === "vehicle" ? 2.8 : 4, 1.1, type === "vehicle" ? 4.3 : 5.7),
        material
      );
      hull.position.y = 1;
      hull.castShadow = true;
      group.add(hull);

      const turretShape = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, .8, 2.2),
        material
      );
      turretShape.position.y = 1.8;
      group.add(turretShape);

      const gun = new THREE.Mesh(
        new THREE.CylinderGeometry(.13, .17, 2.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x292b27 })
      );
      gun.rotation.x = Math.PI / 2;
      gun.position.set(0, 1.85, -1.8);
      group.add(gun);

      for (const side of [-1, 1]) {
        const track = new THREE.Mesh(
          new THREE.BoxGeometry(.65, .9, 5.9),
          new THREE.MeshStandardMaterial({ color: 0x292b25 })
        );
        track.position.set(side * 2.05, .65, 0);
        group.add(track);
      }

      group.userData.health = type === "tank" ? 5 : 3;
      group.userData.maxHealth = group.userData.health;
      group.userData.radius = 3;
    }

    group.position.set(x, groundHeight(x, z), z);
    group.userData.type = type;
    group.userData.alive = true;
    group.userData.speed = type === "sniper" ? 0 : .9 + Math.random() * .45;
    group.userData.direction = Math.random() * Math.PI * 2;
    group.userData.turnTimer = 2 + Math.random() * 4;
    group.userData.attackTimer = 2 + Math.random() * 2;
    group.userData.alert = false;
    group.userData.basePosition = new THREE.Vector3(x, 0, z);

    scene.add(group);
    enemies.push(group);
  }

  function buildMissionBase() {
    const base = new THREE.Group();
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 13, .8, 12),
      new THREE.MeshStandardMaterial({ color: 0x5c6049 })
    );
    platform.position.y = .1;
    base.add(platform);

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(.5, .5, 8, 8),
      new THREE.MeshStandardMaterial({
        color: 0xd2b35c,
        emissive: 0x57451b,
        emissiveIntensity: .5
      })
    );
    beacon.position.y = 4;
    base.add(beacon);

    base.position.set(85, groundHeight(85, -65), -65);
    scene.add(base);
    scenery.push(base);
  }

  // -------------------- INPUT --------------------

  function bindEvents() {
    addEventListener("resize", onResize);

    addEventListener("keydown", e => {
      keys[e.code] = true;

      if (e.code === "Space") e.preventDefault();

      if (e.code === "KeyE" && running && !paused && !gameEnded) {
        switchMode();
      }

      if (e.code === "Escape" && gameStarted && !gameEnded) {
        togglePause();
      }

      if (e.code === "KeyR" && running && !paused) {
        reloadCurrentWeapon();
      }
    });

    addEventListener("keyup", e => {
      keys[e.code] = false;
    });

    renderer.domElement.addEventListener("click", () => {
      if (running && !paused && !gameEnded) {
        renderer.domElement.requestPointerLock?.();
      }
    });

    document.addEventListener("pointerlockchange", () => {
      mouseLocked = document.pointerLockElement === renderer.domElement;
    });

    document.addEventListener("mousemove", e => {
      if (!running || paused || gameEnded) return;

      if (mouseLocked) {
        mouseX += e.movementX;
        mouseY += e.movementY;

        if (mode === "tank") {
          turretYaw -= e.movementX * .0026;
          turret.rotation.y = turretYaw;
        } else {
          yaw -= e.movementX * .0022;
          pitch -= e.movementY * .0022;
          pitch = THREE.MathUtils.clamp(pitch, -1.15, 1.05);
          sniper.rotation.y = yaw;
          sniper.rotation.x = -pitch;
        }
      }
    });

    document.addEventListener("mousedown", e => {
      if (!running || paused || gameEnded) return;

      if (e.button === 2 && mode === "sniper") {
        scoped = true;
        ui.scope.classList.add("active");
      }

      if (e.button === 0) fireWeapon();
    });

    document.addEventListener("mouseup", e => {
      if (e.button === 2) {
        scoped = false;
        ui.scope.classList.remove("active");
      }
    });

    document.addEventListener("contextmenu", e => e.preventDefault());

    ui.start.addEventListener("click", startGame);
    ui.resume.addEventListener("click", togglePause);
    ui.restart.addEventListener("click", restartGame);
    ui.endRestart.addEventListener("click", restartGame);
    ui.next.addEventListener("click", nextMission);

    $("volumeSlider").addEventListener("input", e => {
      volume = Number(e.target.value) / 100;
    });
  }

  function onResize() {
    if (!camera || !renderer) return;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }

  // -------------------- GAME FLOW --------------------

  function startGame() {
    initAudio();
    ui.menu.classList.add("hidden");
    ui.hud.classList.remove("hidden");
    gameStarted = true;
    running = true;
    paused = false;
    gameEnded = false;
    showMessage("DEPLOYMENT CONFIRMED");
  }

  function togglePause() {
    if (gameEnded) return;
    paused = !paused;
    running = !paused;
    ui.pause.classList.toggle("hidden", !paused);

    if (paused) {
      document.exitPointerLock?.();
      scoped = false;
      ui.scope.classList.remove("active");
    }
  }

  function restartGame() {
    location.reload();
  }

  function nextMission() {
    currentMission++;
    if (currentMission > 3) currentMission = 1;

    ui.end.classList.add("hidden");
    ui.hud.classList.remove("hidden");

    score += 500;
    kills = 0;
    missionKills = 5 + currentMission * 2;
    wave++;
    player.health = 100;
    player.armor = 100;
    cannonAmmo = 12;
    sniperAmmo = 8;
    enemies.forEach(e => {
      scene.remove(e);
    });
    enemies = [];
    buildEnemies(5 + currentMission * 2);

    ui.objective.textContent = "Eliminate enemy units";
    $("missionName").textContent =
      ["OPERATION IRON HORIZON", "OPERATION DUST STORM", "OPERATION NIGHTFALL"][currentMission - 1];

    gameEnded = false;
    running = true;
    paused = false;
    updateHUD();
    showMessage("NEW OPERATION: MISSION " + currentMission);
  }

  function finishGame(won) {
    if (gameEnded) return;
    gameEnded = true;
    running = false;
    scoped = false;
    ui.scope.classList.remove("active");
    document.exitPointerLock?.();
    ui.hud.classList.add("hidden");
    ui.end.classList.remove("hidden");

    ui.endTitle.textContent = won ? "MISSION COMPLETE" : "VEHICLE DISABLED";
    ui.endEyebrow.textContent = won ? "OPERATION SUCCESSFUL" : "MISSION FAILED";
    ui.endMessage.textContent = won
      ? "All hostile units have been neutralized. The battlefield is secure."
      : "Your vehicle has been disabled. Mission control has ended the operation.";
    ui.finalScore.textContent = String(score).padStart(6, "0");
    ui.next.classList.toggle("hidden", !won);
  }

  // -------------------- MODE SWITCHING --------------------

  function switchMode() {
    mode = mode === "tank" ? "sniper" : "tank";
    scoped = false;
    switchAnimation = .45;
    ui.scope.classList.remove("active");

    if (mode === "tank") {
      turretYaw = turret.rotation.y;
      showMessage("TANK CONTROL ACTIVE");
    } else {
      yaw = turret.rotation.y;
      pitch = 0;
      showMessage("SNIPER SYSTEM ACTIVE");
    }

    updateHUD();
    playTone(380, .08, "sine");
  }

  // -------------------- FIRING --------------------

  function fireWeapon() {
    if (!running || paused || gameEnded || fireCooldown > 0) return;

    if (mode === "tank") fireCannon();
    else fireSniper();
  }

  function fireCannon() {
    if (cannonReload > 0 || cannonAmmo <= 0) {
      showMessage("CANNON RELOADING - PRESS R");
      return;
    }

    cannonAmmo--;
    cannonReload = 1.35;
    fireCooldown = .22;
    recoil = .45;
    cameraShake = .55;

    const direction = getTankAimDirection();
    const origin = barrel.getWorldPosition(new THREE.Vector3());
    origin.add(direction.clone().multiplyScalar(4.2));

    createProjectile(origin, direction, "shell", 1);
    createFlash(origin, 0xffbd65, 1.6);
    playTone(75, .24, "sawtooth");
    playTone(42, .3, "sine", .07);

    updateHUD();
  }

  function fireSniper() {
    if (sniperReload > 0 || sniperAmmo <= 0) {
      showMessage("SNIPER RELOADING - PRESS R");
      return;
    }

    sniperAmmo--;
    sniperReload = 1.1;
    fireCooldown = .25;

    const direction = getSniperAimDirection();
    const origin = sniperRifle.getWorldPosition(new THREE.Vector3());
    origin.add(direction.clone().multiplyScalar(1.1));

    createProjectile(origin, direction, "sniper", 1);
    createFlash(origin, 0xffe4ad, .55);
    cameraShake = .12;
    playTone(210, .08, "square");

    updateHUD();
  }

  function getTankAimDirection() {
    const direction = new THREE.Vector3(0, 0, -1);
    direction.applyQuaternion(turret.getWorldQuaternion(new THREE.Quaternion()));
    direction.applyQuaternion(tank.quaternion);
    return direction.normalize();
  }

  function getSniperAimDirection() {
    const direction = new THREE.Vector3(0, 0, -1);
    direction.applyQuaternion(sniper.getWorldQuaternion(new THREE.Quaternion()));
    direction.applyQuaternion(tank.quaternion);
    direction.applyAxisAngle(UP, turret.rotation.y);
    direction.applyAxisAngle(UP, 0);
    direction.y += pitch * .45;
    return direction.normalize();
  }

  function createProjectile(origin, direction, type, damage) {
    const shell = type === "shell";
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(shell ? .28 : .09, 8, 8),
      new THREE.MeshBasicMaterial({
        color: shell ? 0xffa34e : 0xfff0ae
      })
    );

    mesh.position.copy(origin);
    scene.add(mesh);

    const trail = new THREE.Mesh(
      new THREE.SphereGeometry(shell ? .13 : .035, 6, 6),
      new THREE.MeshBasicMaterial({
        color: shell ? 0xff6b27 : 0xffe7a1,
        transparent: true,
        opacity: .5
      })
    );
    scene.add(trail);

    projectiles.push({
      mesh,
      trail,
      velocity: direction.clone().multiplyScalar(shell ? 62 : 180),
      type,
      damage,
      life: shell ? 3 : 1.2,
      fromPlayer: true
    });
  }

  function createEnemyProjectile(origin, direction) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(.18, 7, 7),
      new THREE.MeshBasicMaterial({ color: 0xff684d })
    );
    mesh.position.copy(origin);
    scene.add(mesh);

    projectiles.push({
      mesh,
      trail: null,
      velocity: direction.clone().multiplyScalar(37),
      type: "enemy",
      damage: 8,
      life: 4,
      fromPlayer: false
    });
  }

  function reloadCurrentWeapon() {
    if (mode === "tank" && cannonAmmo < 12 && cannonReload <= 0) {
      cannonReload = 1.7;
      showMessage("CANNON RELOADING");
    } else if (mode === "sniper" && sniperAmmo < 8 && sniperReload <= 0) {
      sniperReload = 1.25;
      showMessage("SNIPER RELOADING");
    }
  }

  // -------------------- EFFECTS --------------------

  function createFlash(position, color, size) {
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(size, 10, 8),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: .85
      })
    );
    flash.position.copy(position);
    scene.add(flash);
    effects.push({ mesh: flash, life: .13, maxLife: .13, kind: "flash" });
  }

  function createExplosion(position, size = 2) {
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(size, 12, 10),
      new THREE.MeshBasicMaterial({
        color: 0xff8b39,
        transparent: true,
        opacity: .85
      })
    );
    sphere.position.copy(position);
    scene.add(sphere);
    effects.push({ mesh: sphere, life: .55, maxLife: .55, kind: "explosion" });

    const smoke = new THREE.Mesh(
      new THREE.SphereGeometry(size * .75, 8, 8),
      new THREE.MeshBasicMaterial({
        color: 0x393b32,
        transparent: true,
        opacity: .55
      })
    );
    smoke.position.copy(position);
    scene.add(smoke);
    effects.push({ mesh: smoke, life: 2.1, maxLife: 2.1, kind: "smoke" });

    playTone(48, .35, "sawtooth", .04);
  }

  function updateEffects(dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i];
      effect.life -= dt;

      const progress = 1 - Math.max(0, effect.life) / effect.maxLife;

      if (effect.kind === "explosion") {
        effect.mesh.scale.setScalar(1 + progress * 2.8);
        effect.mesh.material.opacity = Math.max(0, 1 - progress);
      } else if (effect.kind === "smoke") {
        effect.mesh.scale.setScalar(1 + progress * 2.4);
        effect.mesh.position.y += dt * 1.2;
        effect.mesh.material.opacity = Math.max(0, .55 * (1 - progress));
      } else {
        effect.mesh.scale.setScalar(Math.max(.1, 1 - progress));
        effect.mesh.material.opacity = Math.max(0, 1 - progress);
      }

      if (effect.life <= 0) {
        scene.remove(effect.mesh);
        effect.mesh.geometry.dispose();
        effect.mesh.material.dispose();
        effects.splice(i, 1);
      }
    }
  }

  // -------------------- PLAYER MOVEMENT --------------------

  function updateTank(dt) {
    let forward = 0;
    let turn = 0;

    if (keys.KeyW) forward += 1;
    if (keys.KeyS) forward -= 1;
    if (keys.KeyA) turn += 1;
    if (keys.KeyD) turn -= 1;

    const braking = keys.Space;

    const acceleration = braking ? 0 : forward * 18;
    player.velocity += acceleration * dt;
    player.velocity *= Math.pow(braking ? .08 : .91, dt * 4);

    player.velocity = THREE.MathUtils.clamp(player.velocity, -12, 24);

    const speedFactor = Math.min(1, Math.abs(player.velocity) / 7);
    const turnSpeed = 1.25 * (0.35 + speedFactor);

    if (Math.abs(player.velocity) > .15) {
      tank.rotation.y += turn * turnSpeed * dt * Math.sign(player.velocity);
    }

    const forwardVector = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(tank.quaternion);

    tank.position.addScaledVector(forwardVector, player.velocity * dt);

    tank.position.x = THREE.MathUtils.clamp(tank.position.x, -WORLD / 2, WORLD / 2);
    tank.position.z = THREE.MathUtils.clamp(tank.position.z, -WORLD / 2, WORLD / 2);

    const x = tank.position.x;
    const z = tank.position.z;
    tank.position.y = groundHeight(x, z);

    // Small suspension movement
    const bounce = Math.sin(elapsed * 10) * Math.min(.05, Math.abs(player.velocity) * .002);
    tank.position.y += bounce;

    // Barrel recoil
    recoil = Math.max(0, recoil - dt * 1.5);
    barrel.position.z = -1.25 + recoil;

    // Track movement animation
    tank.children.forEach(child => {
      if (child.geometry && child.geometry.type === "CylinderGeometry") {
        child.rotation.x += player.velocity * dt * .1;
      }
    });

    playerSpeed = Math.abs(player.velocity) * 3.6;
    ui.speed.textContent = Math.round(playerSpeed) + " KM/H";
  }

  // -------------------- ENEMY AI --------------------

  function updateEnemies(dt) {
    enemySpawnTimer += dt;

    for (const enemy of enemies) {
      if (!enemy.userData.alive) continue;

      const data = enemy.userData;
      const toPlayer = tank.position.clone().sub(enemy.position);
      const distance = toPlayer.length();
      const directionToPlayer = toPlayer.clone().normalize();

      if (distance < 65) data.alert = true;

      if (data.type !== "sniper") {
        if (data.alert && distance > 19) {
          const targetAngle = Math.atan2(-directionToPlayer.x, -directionToPlayer.z);
          enemy.rotation.y = rotateToward(enemy.rotation.y, targetAngle, dt * .8);

          const forward = new THREE.Vector3(0, 0, -1)
            .applyQuaternion(enemy.quaternion);
          enemy.position.addScaledVector(forward, data.speed * dt);
        } else {
          data.turnTimer -= dt;
          if (data.turnTimer <= 0) {
            data.direction += (Math.random() - .5) * 2;
            data.turnTimer = 2 + Math.random() * 4;
          }

          enemy.rotation.y = rotateToward(enemy.rotation.y, data.direction, dt * .5);

          if (distance > 35) {
            const forward = new THREE.Vector3(0, 0, -1)
              .applyQuaternion(enemy.quaternion);
            enemy.position.addScaledVector(forward, data.speed * .4 * dt);
          }
        }
      } else if (data.alert) {
        enemy.rotation.y = Math.atan2(-directionToPlayer.x, -directionToPlayer.z);
      }

      enemy.position.y = groundHeight(enemy.position.x, enemy.position.z);

      // Enemy attacks
      data.attackTimer -= dt;

      if (data.alert && distance < 80 && data.attackTimer <= 0) {
        data.attackTimer = data.type === "sniper" ? 3.5 : 2.5 + Math.random() * 1.5;

        const start = enemy.position.clone();
        start.y += data.type === "sniper" ? 1.5 : 2.2;

        const aim = tank.position.clone();
        aim.y += 1.3;
        const dir = aim.sub(start).normalize();

        createEnemyProjectile(start, dir);
      }
    }

    // Spawn additional enemy waves after the first group is cleared
    const living = enemies.filter(e => e.userData.alive).length;

    if (living === 0 && kills < missionKills) {
      if (enemySpawnTimer > 2) {
        enemySpawnTimer = 0;
        wave++;
        ui.wave.textContent = String(wave).padStart(2, "0");
        showMessage("ENEMY REINFORCEMENTS DETECTED");
        buildEnemies(Math.min(4 + wave, 9));
      }
    }
  }

  function rotateToward(current, target, amount) {
    let diff = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    return current + THREE.MathUtils.clamp(diff, -amount, amount);
  }

  // -------------------- PROJECTILE COLLISIONS --------------------

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      const oldPosition = p.mesh.position.clone();

      p.mesh.position.addScaledVector(p.velocity, dt);
      p.life -= dt;

      if (p.trail) {
        p.trail.position.copy(oldPosition);
        p.trail.lookAt(p.mesh.position);
      }

      let hit = false;

      if (p.fromPlayer) {
        for (const enemy of enemies) {
          if (!enemy.userData.alive) continue;

          const center = enemy.position.clone();
          center.y += enemy.userData.type === "sniper" ? .9 : 1.2;

          const radius = enemy.userData.radius;
          if (p.mesh.position.distanceTo(center) < radius) {
            hit = true;
            damageEnemy(enemy, p.damage, p.type);
            break;
          }
        }

        // Destructible scenery
        if (!hit && p.type === "shell") {
          for (const object of scenery) {
            if (!object.parent) continue;
            const pos = object.position;
            if (p.mesh.position.distanceTo(pos) < 3.5) {
              hit = true;
              damageScenery(object, p.mesh.position);
              break;
            }
          }
        }
      } else {
        const target = tank.position.clone();
        target.y += 1.2;
        if (p.mesh.position.distanceTo(target) < 3.3) {
          hit = true;
          damagePlayer(p.damage);
        }
      }

      if (p.life <= 0 || hit || p.mesh.position.y < -2) {
        if (p.type === "shell" && hit) {
          createExplosion(p.mesh.position, 2.4);
          damageArea(p.mesh.position, 7);
        } else if (p.type === "enemy" && hit) {
          createFlash(p.mesh.position, 0xff6049, .5);
        }

        removeProjectile(i);
      }
    }
  }

  function removeProjectile(index) {
    const p = projectiles[index];
    scene.remove(p.mesh);
    p.mesh.geometry.dispose();
    p.mesh.material.dispose();

    if (p.trail) {
      scene.remove(p.trail);
      p.trail.geometry.dispose();
      p.trail.material.dispose();
    }

    projectiles.splice(index, 1);
  }

  function damageEnemy(enemy, amount, type) {
    enemy.userData.health -= type === "sniper" ? 2 : 3;

    createFlash(enemy.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xffb26b, .45);

    if (enemy.userData.health <= 0) {
      enemy.userData.alive = false;
      createExplosion(enemy.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 2.2);
      enemy.visible = false;
      kills++;
      score += type === "sniper" ? 150 : 200;
      showMessage(type === "sniper" ? "PRECISION HIT +150" : "HOSTILE VEHICLE DISABLED +200");

      if (kills >= missionKills) {
        completeMission();
      }
    } else {
      score += 25;
      showMessage("TARGET DAMAGED +25");
    }

    updateHUD();
  }

  function damageArea(position, radius) {
    for (const enemy of enemies) {
      if (!enemy.userData.alive) continue;

      const target = enemy.position.clone();
      target.y += 1;
      const distance = target.distanceTo(position);

      if (distance < radius) {
        enemy.userData.health -= 2;
        if (enemy.userData.health <= 0) {
          enemy.userData.alive = false;
          enemy.visible = false;
          createExplosion(enemy.position.clone().add(new THREE.Vector3(0, 1, 0)), 2);
          kills++;
          score += 200;
        }
      }
    }

    if (kills >= missionKills) completeMission();
    updateHUD();
  }

  function damageScenery(object, position) {
    const data = object.userData;
    data.health--;

    createExplosion(position.clone(), 1.3);

    if (data.health <= 0) {
      scene.remove(object);
      object.traverse(child => {
        if (child.geometry) child.geometry.dispose();
      });
      scenery = scenery.filter(item => item !== object);
      score += 50;
      showMessage("STRUCTURE DESTROYED +50");
    }
  }

  function damagePlayer(amount) {
    if (!player.alive) return;

    const absorbed = Math.min(player.armor, amount * .7);
    player.armor -= absorbed;
    player.health -= amount - absorbed;

    player.health = Math.max(0, player.health);
    player.armor = Math.max(0, player.armor);

    ui.damage.style.opacity = ".8";
    setTimeout(() => ui.damage.style.opacity = "0", 180);

    cameraShake = Math.max(cameraShake, .25);
    updateHUD();

    if (player.health <= 0) {
      player.alive = false;
      finishGame(false);
    }
  }

  function completeMission() {
    if (missionComplete) return;
    missionComplete = true;
    score += 1000;
    updateHUD();
    showMessage("OBJECTIVE COMPLETE");
    setTimeout(() => {
      if (!gameEnded) finishGame(true);
    }, 1800);
  }

  // -------------------- CAMERA --------------------

  function updateCamera(dt) {
    const tankQuaternion = tank.quaternion.clone();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(tankQuaternion);

    let targetPosition;
    let lookTarget;

    if (mode === "tank") {
      targetPosition = tank.position.clone()
        .add(new THREE.Vector3(0, 8, 14).applyQuaternion(tankQuaternion));

      lookTarget = tank.position.clone()
        .add(forward.clone().multiplyScalar(14));
      lookTarget.y += 2.4;
    } else {
      const sniperPosition = sniper.getWorldPosition(new THREE.Vector3());
      const sniperForward = getSniperAimDirection();

      if (scoped) {
        targetPosition = sniperPosition.clone().add(new THREE.Vector3(0, .5, .1));
        lookTarget = targetPosition.clone().add(sniperForward.multiplyScalar(100));
        camera.fov = THREE.MathUtils.lerp(camera.fov, 22, dt * 7);
      } else {
        targetPosition = sniperPosition.clone()
          .add(new THREE.Vector3(0, 3.5, 7).applyQuaternion(tankQuaternion));
        lookTarget = sniperPosition.clone().add(sniperForward.multiplyScalar(30));
        camera.fov = THREE.MathUtils.lerp(camera.fov, 65, dt * 5);
      }
    }

    if (cameraShake > 0) {
      targetPosition.x += (Math.random() - .5) * cameraShake;
      targetPosition.y += (Math.random() - .5) * cameraShake;
      cameraShake = Math.max(0, cameraShake - dt * 1.5);
    }

    camera.position.lerp(targetPosition, 1 - Math.pow(.0005, dt));
    camera.lookAt(lookTarget);
    camera.updateProjectionMatrix();

    // Slight camera bob while driving
    if (mode === "tank" && Math.abs(player.velocity) > 1) {
      camera.position.y += Math.sin(elapsed * 8) * .025;
    }

    if (scoped) {
      const distance = tank.position.distanceTo(lookTarget);
      ui.range.textContent = Math.round(distance) + " M";
    }
  }

  // -------------------- HUD --------------------

  function updateHUD() {
    ui.mode.textContent = mode === "tank" ? "TANK MODE" : "SNIPER MODE";

    if (mode === "tank") {
      ui.ammoType.textContent = "CANNON SHELLS";
      ui.ammo.textContent = cannonAmmo;
      ui.reload.textContent = cannonReload > 0 ? "RELOADING..." : "READY";
      ui.crosshair.style.display = "block";
    } else {
      ui.ammoType.textContent = "SNIPER ROUNDS";
      ui.ammo.textContent = sniperAmmo;
      ui.reload.textContent = sniperReload > 0 ? "RELOADING..." : "READY";
      ui.crosshair.style.display = scoped ? "none" : "block";
    }

    ui.health.textContent = Math.round(player.health) + "%";
    ui.armor.textContent = Math.round(player.armor) + "%";
    ui.healthBar.style.width = player.health + "%";
    ui.armorBar.style.width = player.armor + "%";

    ui.score.textContent = String(score).padStart(6, "0");
    ui.objectiveCount.textContent = Math.min(kills, missionKills) + " / " + missionKills;
  }

  function showMessage(message) {
    ui.notification.textContent = message;
    ui.notification.classList.add("show");
    clearTimeout(showMessage.timer);
    showMessage.timer = setTimeout(() => {
      ui.notification.classList.remove("show");
    }, 1500);
  }

  function drawMinimap() {
    const canvas = ui.minimap;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#303e2d";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(185,190,140,.2)";
    ctx.lineWidth = 1;

    for (let i = 0; i < 6; i++) {
      const p = i * 36;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }

    const mapX = x => (x / WORLD + .5) * w;
    const mapZ = z => (z / WORLD + .5) * h;

    ctx.fillStyle = "#e6d18b";
    ctx.beginPath();
    ctx.arc(mapX(tank.position.x), mapZ(tank.position.z), 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#e6d18b";
    ctx.beginPath();
    ctx.moveTo(mapX(tank.position.x), mapZ(tank.position.z));
    ctx.lineTo(
      mapX(tank.position.x) + Math.sin(tank.rotation.y) * 12,
      mapZ(tank.position.z) - Math.cos(tank.rotation.y) * 12
    );
    ctx.stroke();

    for (const enemy of enemies) {
      if (!enemy.userData.alive) continue;
      ctx.fillStyle = "#e36b58";
      ctx.beginPath();
      ctx.arc(mapX(enemy.position.x), mapZ(enemy.position.z), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // -------------------- AUDIO --------------------

  function initAudio() {
    if (audioContext) return;

    try {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      audioEnabled = false;
    }
  }

  function playTone(frequency, duration, type = "sine", gain = .12) {
    if (!audioEnabled || !audioContext || volume <= 0) return;

    try {
      const oscillator = audioContext.createOscillator();
      const amplifier = audioContext.createGain();

      oscillator.type = type;
      oscillator.frequency.value = frequency;
      amplifier.gain.setValueAtTime(gain * volume, audioContext.currentTime);
      amplifier.gain.exponentialRampToValueAtTime(
        .001,
        audioContext.currentTime + duration
      );

      oscillator.connect(amplifier);
      amplifier.connect(audioContext.destination);

      oscillator.start();
      oscillator.stop(audioContext.currentTime + duration);
    } catch (e) {
      // Audio is optional; gameplay continues without it.
    }
  }

  // -------------------- MAIN LOOP --------------------

  function update(dt) {
    elapsed += dt;

    if (switchAnimation > 0) {
      switchAnimation -= dt;
      sniper.position.y = 1.48 + Math.sin(switchAnimation * 12) * .04;
    }

    if (cannonReload > 0) {
      cannonReload -= dt;
      if (cannonReload <= 0) {
        cannonAmmo = 12;
        updateHUD();
      }
    }

    if (sniperReload > 0) {
      sniperReload -= dt;
      if (sniperReload <= 0) {
        sniperAmmo = 8;
        updateHUD();
      }
    }

    fireCooldown = Math.max(0, fireCooldown - dt);

    updateTank(dt);
    updateEnemies(dt);
    updateProjectiles(dt);
    updateEffects(dt);
    updateCamera(dt);
    drawMinimap();
    updateHUD();

    // Slowly changing daylight
    const dayCycle = Math.sin(elapsed * .015) * .5 + .5;
    scene.background.setHSL(.28, .12, .48 + dayCycle * .12);
    scene.fog.color.copy(scene.background);

    // Drift clouds
    scenery.forEach(item => {
      if (item.userData.drift) {
        item.position.x += item.userData.drift * dt;
        if (item.position.x > 140) item.position.x = -140;
      }
    });
  }

  function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), .04);

    if (running && !paused && !gameEnded) {
      update(dt);
    }

    renderer.render(scene, camera);
  }

  // -------------------- START --------------------

  init();

})();
