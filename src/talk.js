// 仲間との会話
// 各ページは [話し手, せりふ]。話し手 'crab' はカベハカニ、'me' はその仲間自身。

const GENERAL = {
  fish: [
    [['me', 'カゴがいっぱいになると、なんだか誇らしい気持ちになるんだ。'], ['crab', 'カニッ（わかる）']],
    [['me', '魚が歩くのは変だって？ 歩かないと残骸が運べないじゃないか。']],
    [['me', '残骸にもいろいろあってね。黒っぽいのほど高く売れるよ。'], ['me', '重いけど、そのぶん運びがいがある！']],
    [['me', 'キミが壁を壊す。ボクが運ぶ。完璧な分担だね。']],
    [['me', '壁の向こうの残骸は取れないから、道を開けてくれると助かるよ。']],
  ],
  squid: [
    [['me', '……ひんやり。'], ['me', 'この迷宮、ちょっと暑い。壁ごと凍らせたくなる。']],
    [['me', '凍った壁は、もろい。ハサミで叩けば、パリン。'], ['crab', 'カニッ！（パリン！）']],
    [['me', 'エビピリ、うるさい。でも、嫌いじゃない。']],
    [['me', '静かに凍らせて、静かに壊す。それが美学。']],
    [['me', '冷気の使いすぎで、自分も少し冷えた。……平気。']],
  ],
  shrimp: [
    [['me', 'ビリビリ～ッ！ 今日も絶好調だぜ！'], ['crab', 'カニッ（まぶしい）']],
    [['me', 'オレの電撃を浴びると、みんな速くなる。速いのはいいことだ！']],
    [['me', '凍った壁にビームを撃つと、気持ちよく砕けるんだよな～！']],
    [['me', 'ヒヤリイカのやつ、ちょっと冷たいけど根はいいやつだぜ。']],
    [['me', 'ビームの撃ちすぎで触角がしびれてきた！ ……まだまだいける！']],
  ],
};

/** 状況に合わせた話題 (あれば優先して話す) */
function situational(id, s) {
  const out = [];
  const crystals = Object.keys(s.crystals).length;
  if (id === 'fish') {
    if (!(s.hlv.fishCap > 0)) out.push([['me', 'もっと大きなカゴがあれば、一度にたくさん運べるんだけどなあ。'], ['me', '母船のショップの「仲間」タブ、見てくれた？']]);
    if (s.carriedFull) out.push([['me', 'キミの背中もいっぱいだね。納品しに行こうか！']]);
  }
  if (id === 'squid' && !(s.hlv.squidRate > 0)) out.push([['me', '連射できたら、もっと凍らせられる。'], ['me', 'ショップの「仲間」タブ……期待してる。']]);
  if (id === 'shrimp' && !(s.hlv.shrimpBeam > 0)) out.push([['me', 'ビームの出力を上げたら、もっとド派手に壊せるぜ！'], ['me', '母船のショップで強化してくれよな！']]);
  if (!(s.lv.chain > 0) && s.broken > 15) {
    const say = { fish: '壁が壊れた衝撃で、隣の壁まで崩れたらすごいよね。', squid: '壊れた壁の衝撃、隣にも伝えられたら……連鎖。', shrimp: '壁から壁へ衝撃が走る「連鎖崩壊」！ ショップにあるらしいぜ！' };
    out.push([['me', say[id]]]);
  }
  if (crystals > 0 && crystals < 3) {
    const say = { fish: `クリスタル、あと${3 - crystals}個だね。どこかの部屋で光ってるはず。`, squid: `クリスタル……あと${3 - crystals}個。きれいだった。`, shrimp: `クリスタルはあと${3 - crystals}個！ ピカピカ光ってるからすぐわかるぜ！` };
    out.push([['me', say[id]]]);
  }
  if (s.ready) {
    const say = { fish: 'いよいよ脱出だね。乗り遅れないでよ！', squid: '母船、直った。……みんなで帰ろう。', shrimp: 'ラスト壁に突撃だ！ オレも乗せてくれよな！' };
    out.push([['me', say[id]], ['crab', 'カニッ！']]);
  }
  if (s.escaped) {
    const say = { fish: '外に出られたのに、まだ壁を壊してるの？ ……まあ付き合うよ。', squid: '脱出しても、壁は壊す。……わかる。', shrimp: '脱出したのにまだ壊すのか！ 最高だぜ！' };
    out.push([['me', say[id]]]);
  }
  return out;
}

export class Talks {
  constructor() { this.count = {}; this.seen = new Set(); }

  /** 次に話す会話 (状況の話題はまだ話していないものを優先、なければ順番に) */
  next(id, s) {
    for (const conv of situational(id, s)) {
      const key = id + conv[0][1];
      if (!this.seen.has(key)) { this.seen.add(key); return conv; }
    }
    const list = GENERAL[id];
    const n = (this.count[id] = (this.count[id] ?? -1) + 1);
    return list[n % list.length];
  }
}
