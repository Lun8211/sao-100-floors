"""All skills, the guard and the drill dummy on the real page, in exact steps of 1/60 s."""
from math import pi

from browser_floor_024_combo import STEPS, spot

KIT = """() => {
  const {fight,player,actions} = test24;
  window.send = (id,phase) => actions.dispatch({id:'combat.'+id,...(phase && {phase})});
  window.ready = () => { tick(400); fight.probe().rules.gain(100); };
  window.lean = (dx,dz) => { for (const [id,v] of [['move.forward',dx],['move.back',-dx],['move.right',dz],['move.left',-dz]]) actions.dispatch(v > 0 ? {id,phase:'start',value:v} : {id,phase:'stop'}); };
  // Runs until the skill under way is over and returns what happened.
  window.follow = (limit = 320) => {
    const before = fight.probe().hits, from = player.clone();
    let bones = turns(), worst = [0,''], steps = 0, count = 9e9, draws = 0, focus = 0, name = null;
    for (let i = 0; i < limit; i++) {
      tick();
      const p = fight.probe(), after = turns();
      for (const k in after) { const a = bones[k].angleTo(after[k])*180/Math.PI; if (a > worst[0]) worst = [a,k+' at '+(p.t ?? 0).toFixed(1)]; }
      bones = after;
      focus = Math.max(focus,fight.focus);
      if (p.skill) { name = p.skill; steps++; if (p.hits > before) count = Math.min(count,p.count); }
      else if (name) break;
    }
    return {name,steps,hits:fight.probe().hits-before,count,worst,focus,next:fight.probe().next,gone:Math.hypot(player.x-from.x,player.z-from.z),x:player.x,y:player.y,z:player.z};
  };
}"""
HITS = dict(kirito=(1,2,8),asuna=(1,1,8))
DASH = dict(kirito=5,asuna=6)
DRILL = (109.5,-37)


# Passers-by who walk into the picture during a skill are drawn too and are no part of it: they wait far away.
ALONE = """() => {
  const {crowd, people} = test24.townLife, away = w => Object.assign(w,{x:test24.player.x+900,y:-test24.player.z});
  crowd.update = () => {};
  crowd.recycle = () => false;
  crowd.members.forEach(away);
  people.forEach(p => { p.walker.update = () => {}; away(p.walker); });
}"""


def leaps(page, hero):
    """How far Q goes: free, up to a target, up to a wall and up to the water."""
    go = """([x,z,dx,dz]) => { test24.teleport(x,z); test24.face(0); lean(0,0); ready(); test24.teleport(x,z); tick(2); lean(dx,dz); send('dash'); tick(); lean(0,0); return follow(); }"""
    far = DASH[hero]
    # With the camera to the west the stick's forward is west and its right is north.
    free = page.evaluate(go,[110.5,-32,1,0])
    assert abs(free["gone"]-far) <= .2, f"{hero} leaps {free['gone']:.2f} m"
    aimed = page.evaluate(go,[113,-34,0,0])
    gap = ((aimed["x"]-116.6)**2+(aimed["z"]+34)**2)**.5
    assert abs(gap-1.55) <= .1 and aimed["hits"] == 1, f"{hero} ends {gap:.2f} m from the dummy: {aimed}"
    wall = page.evaluate(go,[106,-37.5,0,1])
    assert wall["gone"] < 2.6 and wall["z"] > -40, f"{hero} went into the wall: {wall}"
    water = page.evaluate(go,[120.9,-27,-1,0])
    assert 1 < water["gone"] < far-.4 and abs(water["y"]-.8) < .01, f"{hero} at the water: {water}"
    page.evaluate("tick(60)")
    print(f"  {hero}: leaps {free['gone']:.2f} m, stops {gap:.2f} m from a target, {wall['gone']:.1f} m up to a wall, {water['gone']:.1f} m up to the water",flush=True)


def chains(page, hero):
    """Every attack of the loop into every skill and on with the loop."""
    worst = [0,""]
    for number, skill in enumerate(("dash","skill","burst")):
        for move in range(4):
            page.evaluate("([x,z]) => { put(x,z); ready(); }",spot(1.8,pi))
            row = page.evaluate("""([move,skill]) => {
              const {fight} = test24;
              for (let i = 0; i < 400 && !(fight.probe().confirmed && fight.probe().move === move && fight.probe().t > 8); i++) { click(); tick(); }
              fight.probe().rules.gain(100);
              const count = fight.probe().count, taken = send(skill), got = follow();
              let last = null;
              for (let i = 0; i < 40 && last === null; i++) { click(); tick(); const p = fight.probe(); if (p.confirmed) last = p.move; }
              return {...got,taken,before:count,last};
            }""",[move,skill])
            what = f"{hero} {move+1} into {skill}: {row}"
            assert row["taken"] == "accepted" and row["hits"] >= HITS[hero][number], what
            assert row["hits"] <= HITS[hero][number]+2, what
            assert row["count"] > row["before"] or move == 0 and row["count"] >= row["before"], what
            assert row["last"] == row["next"], what
            worst = max(worst,row["worst"])
            # The camera comes close only for the first burst: at the dummies each hero has one cut-in.
            assert row["focus"] == (1 if skill == "burst" and move == 0 else 0), what
    print(f"  {hero}: fastest step of a joint {worst[0]:.1f} degrees, {worst[1]}",flush=True)
    assert worst[0] <= 80, f"{hero} jumps {worst}"
    print(f"  {hero}: 12 ways from the loop into a skill and back, at most {worst[0]:.0f} degrees a step ({worst[1]})",flush=True)


def cancels(page, hero):
    for skill, can in (("dash",True),("skill",True),("burst",False)):
        page.evaluate("([x,z]) => { put(x,z); ready(); }",spot(1.8,pi))
        row = page.evaluate("""skill => {
          const {fight,actions} = test24, steps = [];
          send(skill);
          let name = null;
          for (let i = 0; i < 320; i++) {
            tick();
            const p = fight.probe();
            if (p.skill) name = p.skill; else if (name) break;
            if (p.skill && (p.t > 12 || skill === 'burst')) actions.dispatch({id:'move.sprint',phase:'fire'});
            steps.push(p.mode);
          }
          tick(2);
          const {mode} = fight.probe();
          tick(60);
          return {steps:steps.length,mode};
        }""",skill)
        # The cut-in has been shown before, so the burst starts at once. Since the hit-stop floors (feel.js) a critical blow holds 6 steps, 10 in a burst,
        # instead of 3 (5): up to six crits in a seven-blow burst add 30 steps, so the end depends on the dice.
        want = dict(dash=(24,36),skill=(12,42),burst=(35,200))[skill]
        assert row["mode"] == "dodge" and want[0] <= row["steps"] <= want[1], f"{hero} {skill} and a dodge: {row}"


def drill(page, hero):
    """Hit, stopped, parried and dodged."""
    page.evaluate("([x,z]) => { put(x,z); ready(); }",[DRILL[0],DRILL[1]+1.6])
    row = page.evaluate("""([x,z]) => {
      const {fight,player,actions} = test24, D = fight.probe().drill, out = {};
      const until = (test,n = 400) => { for (let i = 0; i < n && !test(); i++) tick(); };
      const blow = (name,at,act) => {
        until(() => D.phase === 'wait' && !fight.probe().rules.view()[2].left);
        until(() => D.phase === 'windup');
        test24.teleport(x,z+1.6); tick(2);
        // A hit of the hero's own first, for the blow to break the count.
        if (name === 'hit') { click(); tick(18); out.count = fight.probe().count; }
        until(() => D.t >= 36+at);
        act();
        const energy = fight.probe().energy, from = player.clone();
        until(() => D.phase !== 'windup');
        let flinch = 0;
        until(() => { flinch = Math.max(flinch,fight.probe().flinch); return D.phase !== 'swing'; });
        tick(14);
        const p = fight.probe();
        out[name] = {blow:p.blow,phase:D.phase,gone:Math.hypot(player.x-from.x,player.z-from.z),energy:p.energy-energy,count:p.count,flinch};
      };
      blow('hit',0,() => {});
      const spent = fight.probe().rules; spent.ask(3); spent.take(); // room for the energy of the parry
      blow('guard',-20,() => send('parry','start')); send('parry','stop');
      blow('parry',4,() => send('parry','start')); send('parry','stop');
      // Into the dummy, so that the hero stays within its reach.
      blow('dodge',4,() => { lean(0,1); actions.dispatch({id:'move.sprint',phase:'fire'}); });
      lean(0,0);
      return out;
    }""",list(DRILL))
    assert row["hit"]["blow"] == "hit" and row["count"] == 1 and row["hit"]["count"] == 0 and row["hit"]["flinch"] > 5 and .6 < row["hit"]["gone"] < 1, row
    assert row["guard"]["blow"] == "guard" and row["guard"]["gone"] < .25 and not row["guard"]["flinch"], row
    assert row["parry"]["blow"] == "parry" and row["parry"]["phase"] == "staggered" and row["parry"]["energy"] == 15, row
    assert row["dodge"]["blow"] == "dodge" and not row["dodge"]["flinch"], row
    print(f"  {hero}: hit and pushed {row['hit']['gone']:.2f} m, blocked and pushed {row['guard']['gone']:.2f} m, parried, dodged through",flush=True)


def first(session):
    """Every skill of the book, put on and used for the first time with real rendering: each hit counts once on one target,
    no shader is built, and few more draws."""
    for hero, key in (("kirito","1"),("asuna","2")):
        with session() as page:
            page.keyboard.press(key)
            page.wait_for_function("id => test24.fight.probe().id === id",arg=hero,timeout=60000)
            page.evaluate(STEPS)
            page.evaluate(KIT)
            page.evaluate(ALONE)
            skills = page.evaluate("async hero => (window.all = (await import('./combat-data.js')).heroes[hero].skills).map(s => s.id)",hero)
            page.evaluate("([x,z]) => { put(x,z); tick(30,() => {},true); }",spot(1.8,pi))
            rows = []
            for i, skill in enumerate(skills):
                row = page.evaluate("""([i,near]) => { const {renderer} = review24, {info} = renderer, skill = all[i], button = {dash:'dash',main:'skill',guard:'parry',burst:'burst'}[skill.slot];
                  test24.fight.probe().rules.equip(skill); put(...near); ready(); put(...near); tick(20); tick(5,() => {},true);
                  const built = info.programs.length, times = [], auto = info.autoReset, before = test24.fight.probe().hits;
                  info.autoReset = false;
                  const shown = () => { info.reset(); const t = performance.now(); tick(1,() => {},true); renderer.getContext().finish(); times.push(performance.now()-t); return info.render.calls; };
                  const idle = shown(); let most = 0;
                  times.length = 0;
                  send(button,skill.guard && 'start');
                  for (let i = 0; i < 460 && (i < 90 || test24.fight.probe().skill); i++) most = Math.max(most,shown());
                  if (skill.guard) send(button,'stop');
                  info.autoReset = auto;
                  return {built:info.programs.length-built,more:most-idle,hits:test24.fight.probe().hits-before,wanted:skill.hits?.length ?? 0,first:Math.max(...times.slice(0,3)),worst:Math.max(...times)}; }""",[i,spot(1.8,pi)])
                assert row["built"] == 0, f"{hero} {skill} built {row['built']} shaders"
                assert row["more"] <= 5, f"{hero} {skill}: {row}"
                assert row["hits"] == row["wanted"], f"{hero} {skill}: {row}"
                rows.append({**row,"skill":skill})
            print(f"  {hero}, {len(rows)} skills used for the first time: at most {max(r['more'] for r in rows)} more draws, first picture {max(r['first'] for r in rows):.1f} ms, slowest {max(r['worst'] for r in rows):.1f} ms ({max(rows,key=lambda r: r['worst'])['skill']})",flush=True)


def shown(page):
    """The cells count down, the name appears, and a skill without energy only says so."""
    page.evaluate("([x,z]) => { put(x,z); tick(400); send('skill'); tick(12,() => {},true); }",spot(1.8,pi))
    assert page.locator("#skillName").is_visible() and page.locator("#skillName").text_content() == "線性突刺"
    assert page.locator("[data-act=main] b").text_content() == "4"
    page.evaluate("() => { tick(260); const {rules} = test24.fight.probe(); rules.gain(100); rules.ask(3); rules.take(); send('burst'); tick(2,() => {},true); }")
    assert page.locator("#skillName").is_hidden() and page.locator("[data-act=main] b").text_content() == ""
    assert page.locator("[data-act=burst] b").text_content() == "0%"
    assert "能量還沒集滿" in page.locator("#heroMessage").text_content()


def calm(session):
    with session(reduced_motion="reduce") as page:
        page.evaluate(STEPS)
        page.evaluate(KIT)
        page.evaluate("([x,z]) => { put(x,z); ready(); send('burst'); }",spot(1.8,pi))
        row = page.evaluate("follow()")
        assert row["hits"] == 8 and row["focus"] == 0 and page.evaluate("test24.fight.kick.length()") < 1e-6, row


def run(session):
    first(session)
    with session() as page:
        page.evaluate(STEPS)
        page.evaluate(KIT)
        for hero, key in (("kirito","1"),("asuna","2")):
            page.keyboard.press(key)
            for _ in range(100):
                page.wait_for_timeout(200)
                page.evaluate("tick()")
                if page.evaluate("test24.fight.probe().id") == hero:
                    break
            leaps(page,hero)
            chains(page,hero)
            cancels(page,hero)
            drill(page,hero)
        shown(page)
    calm(session)
