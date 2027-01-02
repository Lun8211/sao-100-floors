"""Walking, running and fencing steps with real keys, measured on the bones of both heroes.

The page's clock is driven by hand, so every run has exactly 30, 60 or 144 pictures a second."""
import time

FRAMES = """() => {
  // Frames come only from advance(). Nothing is drawn while bones are measured.
  // The music fades on the same clock, so every waiting callback is kept, not just the last.
  let queue = new Map(), last = 0, now = performance.now();
  window.requestAnimationFrame = run => { queue.set(++last,run); return last; };
  window.cancelAnimationFrame = id => { queue.delete(id); };
  const step = at => { const due = queue; queue = new Map(); for (const run of due.values()) run(at); };
  const {renderer} = review24, draw = renderer.render;
  window.advance = (seconds,fps,see = () => {}) => {
    renderer.render = () => {};
    const frames = Math.round(seconds*fps);
    for (let i = 0; i < frames; i++) {
      now += 1000/fps;
      step(now);
      see(i);
    }
    renderer.render = draw;
  };
  return new Promise(done => setTimeout(done,200));
}"""

def quick_click(page, x, y):
    """A click of 60 ms by its own time stamps. Playwright's click releases only after the page has answered the
    press, so a busy page turns it into a real hold, which rightly is no attack."""
    cdp, at = page.context.new_cdp_session(page), time.time()
    for kind, buttons, stamp in (("mousePressed",1,at),("mouseReleased",0,at+.06)):
        cdp.send("Input.dispatchMouseEvent",dict(type=kind,x=x,y=y,button="left",buttons=buttons,clickCount=1,timestamp=stamp))
    cdp.detach()


# Heel, ball and tip of a sole are taken from the standing hero and then carried along by the foot and toe bones.
PROBE = """() => {
  const {fight,player} = test24, V = () => new (Object.getPrototypeOf(test24.camera.position).constructor)();
  const soles = {kirito:[[-.065,0],[.115,0],[.2,.01]],asuna:[[-.055,0],[.1,0],[.185,.01]]};
  const keys = ['hips','spine','chest','neck','head','upper','lower','hand','offUpper','offLower','offHand','thighR','calfR','footR','thighL','calfL','footL'];
  let points, last = {}, touch = {};
  const hero = () => fight.probe();
  const body = () => { let o = hero().poser.bone('hips'); while (o.parent.parent) o = o.parent; return o; };
  const bodyYaw = () => { let o = hero().poser.bone('hips'); while (o && o.position !== player) o = o.parent; return o.rotation.y; };
  window.fit = () => {
    const {id,poser,gait} = hero(), yaw = bodyYaw();
    body().updateMatrixWorld(true);
    points = ['R','L'].flatMap(s => {
      const foot = poser.bone('foot'+s), at = foot.getWorldPosition(V()), angle = yaw-gait.pose()[s === 'R' ? 'right' : 'left'][4]*Math.PI/180;
      return soles[id].map(([f,up],i) => {
        const bone = i < 2 ? foot : poser.bone('toe'+s);
        return {s,bone,local:bone.worldToLocal(V().set(at.x-f*Math.cos(angle),player.y+up,at.z+f*Math.sin(angle)))};
      });
    });
    last = {}; touch = {};
  };
  // Runs on with the keys that are down and returns the worst of everything.
  window.measure = (seconds,fps) => {
    const row = {speed:0,drift:0,low:0,float:0,turn:0,bone:'',off:0,modes:{},combat:[],draws:0}, from = [player.x,player.z];
    let drawn = hero().drawn, x = player.x, z = player.z;
    advance(seconds,fps,i => {
      const {poser,gait,mode,combat,target,drawn:out} = hero(), down = gait.planted(), lowest = {R:9,L:9};
      body().updateMatrixWorld(true);
      row.speed += Math.hypot(player.x-x,player.z-z)/seconds;
      [x,z] = [player.x,player.z];
      for (const k of keys) {
        const q = poser.bone(k)?.quaternion;
        if (!q) continue;
        // Per step of 1/60 s, however many steps the picture took.
        const turn = last[k] ? last[k].angleTo(q)*180/Math.PI*Math.min(1,fps/60) : 0;
        if (turn > row.turn) [row.turn,row.bone] = [turn,k+' at '+i];
        last[k] = q.clone();
      }
      points.forEach(({s,bone,local},n) => {
        const w = bone.localToWorld(local.clone()), up = w.y-player.y;
        row.low = Math.min(row.low,up);
        lowest[s] = Math.min(lowest[s],up);
        if (up < .006 && down[s === 'R' ? 'right' : 'left']) {
          touch[n] ??= w;
          row.drift = Math.max(row.drift,Math.hypot(w.x-touch[n].x,w.z-touch[n].z));
        } else delete touch[n];
      });
      for (const s of ['R','L']) if (down[s === 'R' ? 'right' : 'left']) row.float = Math.max(row.float,lowest[s]);
      const to = Math.atan2(target[2]-player.z,player.x-target[0])-bodyYaw();
      row.off = Math.max(row.off,Math.abs(Math.atan2(Math.sin(to),Math.cos(to)))*180/Math.PI);
      row.modes[mode] = (row.modes[mode] ?? 0)+1;
      if (row.combat.at(-1) !== combat) row.combat.push(combat);
      if (out !== drawn) { row.draws++; drawn = out; }
    });
    row.gone = [player.x-from[0],player.z-from[1]];
    return row;
  };
}"""

# A bone may turn this far in 1/60 s. The fastest joint is the shin: about 46 degrees at the take-off of a run, 60 when a
# hero turns round to leave the range.
TURN = 65
YARD = (112,-34)
LIMITS = dict(drift=.03,low=-.02,float=.03,turn=TURN)


class Keys:
    def __init__(self, page):
        self.page, self.down = page, set()

    def hold(self, *keys):
        for key in self.down-set(keys):
            self.page.keyboard.up(key)
        for key in keys:
            if key not in self.down:
                self.page.keyboard.down(key)
        self.down = set(keys)

    def run(self, seconds, fps, *keys):
        self.hold(*keys)
        return self.page.evaluate("([s,fps]) => measure(s,fps)",[seconds,fps])

    def put(self, x, z, yaw):
        """Stands the hero somewhere, at rest."""
        self.hold()
        self.page.evaluate("([x,z,yaw]) => { test24.teleport(x,z); test24.face(yaw); advance(1.2,60); fit(); }",[x,z,yaw])


def check(row, what, worst, **more):
    for key, limit in LIMITS.items():
        value = row[key]
        assert (value >= limit if key == "low" else value <= limit), f"{what}: {key} {value:.3f} {row['bone'] if key == 'turn' else ''}"
        worst[key] = (min if key == "low" else max)(worst.get(key,0),value)
    for key, value in more.items():
        if key == "speed":
            assert abs(row["speed"]/value-1) < .02, f"{what}: {row['speed']:.3f} m/s instead of {value}"
        else:
            assert set(row["modes"]) == {value}, f"{what}: {row['modes']}"


def gaits(keys, hero):
    worst = {}
    for fps in (30,60,144):
        keys.put(-160,0,0)
        check(keys.run(.4,fps,"w"),f"{hero} starts walking at {fps}",worst)
        check(keys.run(2.5,fps,"w"),f"{hero} walks at {fps}",worst,speed=2.8,mode="walk")
        check(keys.run(.4,fps,"w","Shift"),f"{hero} starts running at {fps}",worst)
        check(keys.run(2.5,fps,"w","Shift"),f"{hero} runs at {fps}",worst,speed=6,mode="run")
        check(keys.run(.4,fps,"w"),f"{hero} slows down at {fps}",worst)
        check(keys.run(1,fps,"w"),f"{hero} walks again at {fps}",worst,speed=2.8,mode="walk")
        check(keys.run(1,fps),f"{hero} stops at {fps}",worst)
        # Facing the middle dummy from its east side: the camera looks west.
        for key, speed, x, z in (("w",3.2,120.6,0),("s",2.2,117.8,0),("d",2.8,120.8,1.4),("a",2.8,120.8,-1.4)):
            keys.put(x,YARD[1]+z,0)
            row = keys.run(.3,fps,key)
            check(row,f"{hero} sets out with {key} at {fps}",worst)
            # Sideways the pace depends on the angle to the target, so the measured part runs past it.
            row = keys.run(.9 if key == "s" else .5,fps,key)
            check(row,f"{hero} fences with {key} at {fps}",worst,speed=speed,mode="combat")
            assert row["off"] <= 10, f"{hero} looks {row['off']:.1f} degrees past the target with {key} at {fps}"
            worst["off"] = max(worst.get("off",0),row["off"])
            check(keys.run(.6,fps),f"{hero} stands after {key} at {fps}",worst)
    print(f"  {hero}: drift {worst['drift']*100:.1f} cm, below {-worst['low']*100:.1f} cm, above {worst['float']*100:.1f} cm,"
          f" {worst['turn']:.0f} degrees a step, {worst['off']:.1f} degrees off the target",flush=True)


def rules(keys, page):
    """Who runs, who dodges, and when the sword is out."""
    keys.put(-160,0,0)
    assert keys.run(.5,60,"Shift")["speed"] < .001, "Shift alone moved"
    for held in (("w",),("ArrowUp",),("w","ArrowUp"),("ArrowUp",)):
        row = keys.run(.6,60,*held)
        assert set(row["modes"]) == {"walk"} and row["gone"][0] < -1.2, f"{held}: {row}"
    assert "run" in keys.run(.5,60,"ArrowUp","Shift")["modes"], "Shift and the arrow up do not run"
    assert "run" in keys.run(.5,60,"ArrowUp","n")["modes"], "N does not run"
    keys.put(-160,0,0)
    row = keys.run(1,60,"ArrowDown")
    assert row["gone"][0] > 2.3, f"the arrow down does not go back: {row}"
    yaw = page.evaluate("test24.actions.yaw")
    keys.run(.3,60,"ArrowLeft")
    assert page.evaluate("test24.actions.yaw") > yaw, "the arrow left no longer turns the view"
    page.keyboard.up("ArrowLeft")

    # Run into the range from the south with Shift down: draw, no dodge. Press again: one dodge, away from the dummy.
    # Walk out with Shift down: run on.
    keys.put(115.8,-19,-1.5708)
    row = keys.run(1.5,60,"w","Shift")
    assert row["combat"] == [False,True] and "dodge" not in row["modes"], row
    row["draws"] += keys.run(.8,60)["draws"]
    assert row["draws"] == 1 and page.evaluate("test24.fight.probe().drawn"), f"the sword was not drawn: {row}"
    keys.run(.9,60,"w")
    keys.run(.3,60)
    row = keys.run(1.6,60,"Shift")
    assert row["modes"].get("dodge") == 30 and set(row["modes"]) == {"dodge","combat"}, row["modes"]
    assert abs((row["gone"][0]**2+row["gone"][1]**2)**.5-3.6) < .1 and row["gone"][1] > 2.5, f"dodge went {row['gone']}"
    keys.run(.1,60)
    row = keys.run(2.2,60,"s","Shift")
    assert row["combat"][-1] is False and row["modes"].get("run",0) > 20 and row["draws"] == 1, row
    keys.run(.2,60)

    # Pacing over the border changes nothing until a metre past it.
    keys.put(115,-26.3,-1.5708)
    assert page.evaluate("test24.fight.probe().combat")
    for key in "swswsw":
        row = keys.run(.35,60,key)
        assert row["combat"] == [True] and not row["draws"], f"flicker on the border: {row}"

    # Attacking outside says so and does nothing. A drag says nothing.
    keys.put(-160,0,0)
    page.mouse.move(640,300)
    page.mouse.down()
    page.mouse.move(840,300,steps=5)
    page.mouse.up()
    page.evaluate("advance(.1,60)")
    assert "這裡不能戰鬥" not in page.locator("#heroMessage").text_content()
    quick_click(page,640,300)
    page.evaluate("advance(.1,60)")
    assert "這裡不能戰鬥" in page.locator("#heroMessage").text_content(), "no word about fighting here"
    assert page.evaluate("test24.fight.probe().swings") == 0

    # Losing the focus or opening the map ends the run.
    for end in ("dispatchEvent(new Event('blur'))","test24.actions.dispatch({id:'ui.map'})"):
        keys.put(-160,0,0)
        keys.run(.5,60,"w","Shift")
        page.evaluate(end)
        page.evaluate("advance(.5,60)")
        row = page.evaluate("measure(.5,60)")
        assert row["speed"] < .001, f"still going after {end}"
        if "map" in end:
            page.evaluate(end)
        keys.hold()


def touch(session):
    with session(has_touch=True,is_mobile=True,viewport=dict(width=390,height=844)) as page:
        page.evaluate(FRAMES)
        page.evaluate(PROBE)
        keys = Keys(page)
        box = page.locator("#stick").bounding_box()
        cdp = page.context.new_cdp_session(page)
        def push(kind, share=None):
            spot = [] if share is None else [dict(x=box["x"]+box["width"]/2,y=box["y"]+box["height"]/2-36*share)]
            cdp.send("Input.dispatchTouchEvent",dict(type=kind,touchPoints=spot))
        keys.put(-160,0,0)
        push("touchStart",.5)
        assert set(page.evaluate("measure(.6,30)")["modes"]) == {"walk"}
        push("touchMove",1.1)
        page.evaluate("advance(.4,30)")
        row = page.evaluate("measure(1,30)")
        assert set(row["modes"]) == {"run"} and abs(row["speed"]/6-1) < .02, row
        push("touchEnd")
        keys.put(118.8,YARD[1],0)
        page.locator("[data-act=dodge]").tap()
        row = page.evaluate("measure(1,30)")
        assert row["modes"].get("dodge",0) >= 14 and abs(row["gone"][0]-3.6) < .12, row
        keys.put(118.4,YARD[1],0)
        page.locator("[data-act=attack]").tap()
        page.evaluate("advance(.6,30)")
        assert page.evaluate("test24.fight.probe().swings") == 1, "the thumb button does not attack"
        push("touchStart",1.1)
        assert "run" not in page.evaluate("measure(.6,30)")["modes"], "a full stick runs in a fight"
        push("touchEnd")


# The lowest point of the skin at every step of a roll: something always touches the ground and nothing goes under it.
ROLL = """turned => {
  const {fight,player,camera} = test24, V = () => new (Object.getPrototypeOf(camera.position).constructor)(), {poser,gait} = fight.probe(), p = V(), q = V();
  let top = poser.bone('hips'), mesh;
  while (top.parent !== null && top.position !== player) top = top.parent;
  poser.bone('hips').parent.parent.traverse(n => { if (n.isSkinnedMesh) mesh ??= n; });
  const {position,skinIndex,skinWeight} = mesh.geometry.attributes, names = mesh.skeleton.bones.map(b => b.name), owner = [];
  // The roots of the long hair hang on the head and on the strands; the skull itself follows no strand.
  const mane = i => [0,1,2,3].reduce((sum,j) => sum+(/Mane|Lock/.test(names[skinIndex.getComponent(i,j)]) ? skinWeight.getComponent(i,j) : 0),0);
  for (let i = 0; i < position.count; i++) { if (mane(i) > .1) { owner.push('Mane'); continue; } let b = 0, w = 0; for (let j = 0; j < 4; j++) if (skinWeight.getComponent(i,j) > w) { w = skinWeight.getComponent(i,j); b = skinIndex.getComponent(i,j); } owner.push(names[b]); }
  const row = {steps:0,unsafe:0,low:9,high:-9,head:9,tip:9,flip:0,eye:0,lost:0,pitch:0,turn:0,body:0,hidden:0,foe:0,bare:0}, from = [player.x,player.z], start = camera.position.y;
  const pitch = () => Math.asin(-camera.getWorldDirection(q).y)*180/Math.PI, {yaw} = test24.actions;
  let eye = start, path = 0, view = pitch();
  for (let i = 0; i < 31; i++) {
    advance(1/60,60);
    const roll = gait.roll();
    // How far the camera went up and down again. A wall behind it may bring it nearer and lower, one way only.
    path += Math.abs(camera.position.y-eye);
    eye = camera.position.y;
    row.eye = path-Math.abs(eye-start);
    if (!roll) continue;
    row.steps++;
    if (i < 29 && !fight.probe().safe) row.unsafe++;
    row.flip = Math.max(row.flip,roll.flip);
    top.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const cover = mesh.material.userData.cover;
    if (cover && cover.value < 1 && i > 1) row.bare++;
    const now = pitch(), parts = {head:[0,0],body:[0,0]};
    row.pitch = Math.max(row.pitch,now);
    row.turn = Math.max(row.turn,Math.abs(now-view));
    view = now;
    // An enemy three metres in front of him, at the height of the chest.
    row.foe = Math.max(row.foe,q.set(player.x-3*Math.cos(yaw),player.y+1.2,player.z+3*Math.sin(yaw)).project(camera).y);
    let low = 9;
    for (let n = 0; n < position.count; n++) {
      // Parts of him outside the picture. The first steps still show how he stood before.
      if (n%4 === 0) {
        mesh.getVertexPosition(n,q).applyMatrix4(mesh.matrixWorld).project(camera);
        const out = Math.abs(q.x) > 1 || Math.abs(q.y) > 1, part = parts[owner[n] === 'Head' ? 'head' : /spine|chest|neck/i.test(owner[n]) ? 'body' : ''];
        if (out && i >= turned) row.lost++;
        if (part) { part[1]++; part[0] += out; }
      }
      if (/Front|Side|Back|Mane|Lock/.test(owner[n])) continue;
      const y = mesh.getVertexPosition(n,p).applyMatrix4(mesh.matrixWorld).y-player.y;
      low = Math.min(low,y);
      if (owner[n] === 'Head') row.head = Math.min(row.head,y);
    }
    row.body = Math.max(row.body,parts.body[0]/parts.body[1]);
    if (parts.head[0] > parts.head[1]/4) row.hidden++;
    row.low = Math.min(row.low,low);
    row.high = Math.max(row.high,low);
    row.tip = Math.min(row.tip,poser.grip.localToWorld(V().set(0,1,0)).y-player.y);
  }
  row.gone = Math.hypot(player.x-from[0],player.z-from[1]);
  return row;
}"""


def rolls(keys, page, hero):
    worst = dict(low=0,high=0,head=1)
    for way, x in (("w",120.95),("d",119.4),("s",118.3),(None,118.3)):
        keys.put(x,YARD[1],0)
        page.evaluate("advance(1,60)")
        if way:
            page.keyboard.down(way)
        page.keyboard.press("Shift")
        row = page.evaluate(ROLL,3)
        if way:
            page.keyboard.up(way)
        what = f"{hero} rolls with {way}: {row}"
        assert row["steps"] == 30 and not row["unsafe"] and row["flip"] > 355 and abs(row["gone"]-3.6) < .15, what
        assert row["low"] > -.03 and row["high"] <= .03 and row["head"] > -.01 and row["tip"] > .05, what
        assert not row["lost"], f"the hero leaves the picture: {what}"
        assert not row["bare"], f"the shorts do not reach down to the stockings: {what}"
        assert row["eye"] < .02, f"the camera bobs with the roll: {what}"
        worst = dict(low=min(worst["low"],row["low"]),high=max(worst["high"],row["high"]),head=min(worst["head"],row["head"]))
    # Backwards to a house wall, with the camera squeezed between: an even turn to 50 degrees at most, the enemy stays in the
    # picture and so does the upper body. The feet may leave it, and the head for a moment while it is tucked under him.
    page.evaluate("window.calm = Object.getOwnPropertyDescriptor(test24.foes,'engaged'); Object.defineProperty(test24.foes,'engaged',{get:() => true,configurable:true})")
    keys.put(-84,-74,3.1416)
    page.keyboard.down("s")
    page.keyboard.press("Shift")
    row = page.evaluate(ROLL,0)
    page.keyboard.up("s")
    page.evaluate("Object.defineProperty(test24.foes,'engaged',calm)")
    what = f"{hero} rolls back to a wall: {row}"
    assert row["steps"] == 30 and row["gone"] < 2.5 and row["pitch"] < 50.5 and row["turn"] < 1.9 and row["foe"] < 1, what
    assert row["body"] < .05 and row["hidden"] <= 5, what
    print(f"  {hero} rolls: lowest point {worst['low']*100:.1f} to {worst['high']*100:.1f} cm, head {worst['head']*100:.1f} cm off the ground",flush=True)


def run(session):
    with session() as page:
        page.evaluate(FRAMES)
        page.evaluate(PROBE)
        keys = Keys(page)
        for key, hero in (("1","kirito"),("2","asuna"),("3","yuuki")):
            page.keyboard.press(key)
            for _ in range(300):
                page.evaluate("advance(.05,60)")
                if page.evaluate("test24.fight.probe().id") == hero:
                    break
                page.wait_for_timeout(100)
            page.evaluate("window.fit = () => {}")
            rolls(keys,page,hero)
    with session() as page:
        page.keyboard.press("2")
        page.wait_for_function("test24.fight.probe().id === 'asuna'",timeout=60000)
        page.keyboard.press("1")
        page.wait_for_function("test24.fight.probe().id === 'kirito'")
        page.evaluate(FRAMES)
        page.evaluate(PROBE)
        keys = Keys(page)
        gaits(keys,"kirito")
        rules(keys,page)
        page.keyboard.press("2")
        page.evaluate("advance(.2,60)")
        gaits(keys,"asuna")
    touch(session)
