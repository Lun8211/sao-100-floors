// 攻略組的名單：八組，一組六格，一格一個人。亮的醒著、粉的睡著了、暗紫的沉進根壁；前排的盾衛那一組底下有一條線。
// 第一組的前三格是玩家、亞絲娜、Corin。字只有「攻略組」與還醒著幾個人。
export function createRaidHud({ t }) {
  const team = document.querySelector('#team');
  team.querySelector('.raid')?.remove();
  team.insertAdjacentHTML('beforeend', '<div class="raid" hidden><b></b><span></span><em></em></div>');
  const box = team.querySelector('.raid'),
    [name, rows, left] = box.children;
  let key = '',
    built = false,
    cells = [],
    groups = [];
  const build = R => {
    built = true;
    rows.innerHTML = R.squads.map(s => `<u>${'<i></i>'.repeat(s.id === 'own' ? 6 : s.men.length)}</u>`).join('');
    groups = [...rows.children];
    cells = groups.map(u => [...u.children]);
  };
  return {
    update(g, on) {
      const R = g.raid,
        show = !!R && on;
      if (box.hidden === show) box.hidden = !show;
      if (!show) return;
      document.body.classList.toggle('raided', true);
      if (!built) build(R);
      const down = a => (a.dead || a.state === 'gone' ? 2 : a.state === 'sleep' ? 1 : 0),
        state = R.squads.map(s => [
          ...(s.id === 'own' ? [g.player, g.ally, g.ally2].map(down) : []),
          ...s.men.map(i => (R.men[i].down === 'gone' ? 2 : R.men[i].down ? 1 : 0)),
        ]),
        front = R.squads.findIndex(s => s.job === 'front'),
        now = front + state.map(l => l.join('')).join() + t('hud.raid');
      if (now === key) return;
      key = now;
      name.textContent = t('hud.raid');
      left.textContent = state.flat().filter(v => !v).length;
      state.forEach((l, i) => {
        groups[i].className = i === front ? 'front' : '';
        l.forEach((v, k) => (cells[i][k].className = ['', 'zz', 'no'][v]));
      });
    },
    dispose() {
      document.body.classList.remove('raided');
      box.remove();
    },
  };
}
