/* ============================================================
   0-B. ACTION TIMING DERIVATION
   RECOVERY 기본값을 비례 계산한다("fireTime = duration * ratio").
   Idle/Move는 반복 재생이라 타이밍이 필요 없으므로 대상이 아니다.
   ============================================================ */
function deriveActionTiming(clip, { fireRatio = 0.4, minStartup = 0.08, minRecovery = 0.12 } = {}) {
  if (!clip) return { startup: 0.15, recovery: 0.3, duration: 0.45 };
  const duration = Math.max(0.15, clip.duration);
  const startup = Math.max(minStartup, duration * fireRatio);
  const recovery = Math.max(minRecovery, duration - startup);
  return { startup, recovery, duration };
}

// 추가 수정사항 16: 모든 액션은 movementLock/spellLock 대신 동일한
// { clips, startup, recovery, cancelable(=cancelToMove), cancelToSpell }
// 데이터 구조로 행동 가능 여부가 결정된다 - 챔피언마다 로직을 새로
// 짜는 게 아니라 이 데이터 테이블만 바뀐다.
function buildActionData(resolver, abilityResolver) {
  const data = {};

  const attackNames = resolver.namesFor('attack');
  let attackVariants = attackNames.length ? attackNames : resolver.namesFor('idle');
  const cid = abilityResolver.championId;
  const hooks = CHAMPION_ACTION_DATA_HOOKS[cid] || NO_ACTION_DATA_HOOKS;
  // 챔피언 전용 평타 클립 목록(전환·여분 클립이 자동 채점에 섞이는 챔피언). null이면 자동 채점 결과 그대로.
  if (hooks.attackClips) { const v = hooks.attackClips(resolver); if (v) attackVariants = v; }
  // 왼손·오른손 평타 클립(기본 Attack1_Hit/Attack2_Hit). 세트는 챔피언 파일에서 왼손=Attack2_Hit, 오른손=Spell1_B로 정한다.
  const hand = hooks.handClips ? hooks.handClips(resolver) : { left: 'Attack1_Hit', right: 'Attack2_Hit' };
  const leftClip = resolver.clipByName(hand.left);
  const leftClipName = hand.left;
  const rightClip = resolver.clipByName(hand.right);
  if (leftClip && rightClip) {
    const rightClipName = hand.right;
    const rest = attackVariants.filter((n) => n !== leftClipName && n !== rightClipName);
    attackVariants = [leftClipName, rightClipName, ...rest];
    console.log(`[ANIMATION] 세트 왼손/오른손 매핑 적용: ${leftClipName}(왼손) / ${rightClipName}(오른손)`);
  }
  const attackKeys = getAttackSequenceNames(cid);
  attackKeys.forEach((key, i) => {
    const primary = attackVariants[i] || attackVariants[0];
    const clip = resolver.clipByName(primary);
    const timing = deriveActionTiming(clip, { fireRatio: 0.45 });
    // singleClipAttackKeys에 든 칸은 폴백 후보 없이 클립 1개만 쓴다(세트 왼손·오른손). 다른 칸은 폴백 후보 목록을 붙인다.
    const clipsForKey = (hooks.singleClipAttackKeys && hooks.singleClipAttackKeys.includes(key))
      ? [primary]
      : [primary, ...attackVariants.filter(n => n !== primary)];
    data[key] = { clips: clipsForKey, timeScale: 1.0, ...timing, cancelable: true, cancelToMove: true, cancelToSpell: true, dmg: 10 };
  });
  if (hooks.afterAttacks) hooks.afterAttacks(data, attackVariants);
  {
    const critNames = resolver.namesFor('crit').length ? resolver.namesFor('crit') : attackVariants;
    const clip = resolver.clipByName(critNames[0]);
    const timing = deriveActionTiming(clip, { fireRatio: 0.5 });
    data.crit = { clips: critNames, timeScale: 1.0, ...timing, cancelable: true, cancelToMove: true, cancelToSpell: true, dmg: 24 };
  }

  // 패시브(2연속 공격) 4타 전용 클립 - 'passive' 역할이 비어 있으면(대부분의
  // 챔피언) clips:[]로 남고, _masteryiArmPassiveAttack()이 이를 확인해
  // 조용히 기존 attack1/2 순환으로 폴백한다(요청 문서 2 섹션 4/17 원칙:
  // "없으면 인덱스로 추측하지 말고 그냥 이름 검색 결과를 그대로 믿는다").
  {
    const passiveNames = resolver.namesFor('passive');
    const clip = passiveNames.length ? resolver.clipByName(passiveNames[0]) : null;
    const timing = deriveActionTiming(clip, { fireRatio: 0.45 });
    data.passive = { clips: passiveNames, timeScale: 1.0, ...timing, cancelable: true, cancelToMove: true, cancelToSpell: true, dmg: 10 };
  }

  // Q/W/E/R은 이제 순수 점수 기반 resolver가 아니라 ChampionAbilityResolver
  // (챔피언 DB 1~2순위 -> 정확 패턴 3순위 -> 점수 추론 4~5순위 -> 수동 6순위)의
  // 결과를 사용한다. 방향별 변형도 abilityResolver를 통해서만 조회한다.
  const mkDirectional = (dirKey, dmg) => {
    // 방향별 Q 클립을 챔피언이 정하면 그것을 쓴다(모데카이저: 방향별 본체 모션이 없어 항상 Spell1).
    const names = hooks.qDirectionalClips ? hooks.qDirectionalClips(dirKey) : abilityResolver.directionalNamesFor('q', dirKey);
    const clip = resolver.clipByName(names[0]);
    const timing = deriveActionTiming(clip, { fireRatio: 0.35 });
    return { clips: names, timeScale: 1.0, ...timing, cancelable: true, cancelToMove: true, cancelToSpell: false, dmg };
  };
  data.qLeft = mkDirectional('left', 18);
  data.qRight = mkDirectional('right', 18);
  data.qForward = mkDirectional('forward', 18);
  data.qBack = mkDirectional('back', 18);

  {
    const names = abilityResolver.namesFor('w');
    const clip = resolver.clipByName(names[0]);
    const timing = deriveActionTiming(clip, { fireRatio: 0.5 });
    data.w = { clips: names, timeScale: 1.0, ...timing, cancelable: true, cancelToMove: true, cancelToSpell: false, buffDuration: 5.0 };
  }

  {
    const eNames = abilityResolver.namesFor('e');
    const clip1 = resolver.clipByName(eNames[0]);
    const t1 = deriveActionTiming(clip1, { fireRatio: 0.4 });
    data.e1 = { clips: eNames, timeScale: 1.0, ...t1, cancelable: true, cancelToMove: true, cancelToSpell: false, dmg: 14 };
    if (eNames.length > 1) {
      const clip2 = resolver.clipByName(eNames[1]);
      const t2 = deriveActionTiming(clip2, { fireRatio: 0.4 });
      data.e2 = { clips: [eNames[1], ...eNames.filter(n => n !== eNames[1])], timeScale: 1.0, ...t2, cancelable: true, cancelToMove: true, cancelToSpell: false, dmg: 20 };
    } else {
      data.e2 = { ...data.e1, dmg: 20 };
    }
  }

  // R: windup->channel->cast 3단계는 'channel' 역할(범용 애니메이션 스코어러
  // 담당, 챔피언 DB와 무관)과 abilityResolver가 고른 'r' 클립이 모두 있을 때만
  // 사용한다. 못 찾으면 R도 Q/E와 동일하게 단일 STARTUP->FIRE->RECOVERY로 축소.
  const channelNames = resolver.namesFor('channel');
  const rNames = abilityResolver.namesFor('r');
  data.hasRChannel = channelNames.length > 0 && rNames.length > 0;
  if (data.hasRChannel) {
    const windupClip = resolver.clipByName(channelNames[0]);
    const wd = windupClip ? Math.max(0.2, windupClip.duration * 0.4) : 0.6;
    const cd = windupClip ? Math.max(0.4, windupClip.duration * 0.6) : 1.3;
    data.rWindup = { clips: channelNames, timeScale: 1.0, duration: wd };
    data.rChannel = { clips: channelNames, timeScale: 1.0, duration: cd };
  }
  {
    const clip = resolver.clipByName(rNames[0]);
    const timing = deriveActionTiming(clip, { fireRatio: 0.25 });
    data.rCast = { clips: rNames.length ? rNames : resolver.namesFor('idle'), timeScale: 1.0, ...timing, cancelable: false, cancelToMove: false, cancelToSpell: false, dmg: 60 };
  }

  // 챔피언 전용 클립 고정(치명타·강화 평타·대기·이동 등). 대기·이동은 여기서 정하지 않으면 아래 자동 채점 결과를 쓴다.
  if (hooks.adjust) hooks.adjust(data, resolver);
  data.idle = data.idle || { clips: resolver.namesFor('idle') };
  // 버그 수정: 아래 줄이 항상 무조건 data.move를 새로 만들어 덮어써서,
  // 바로 위(이즈리얼)나 파일 위쪽(닐라)에서 이미 정확하게 고정해 둔
  // data.move가 매번 범용 점수 매칭 결과로 도로 바뀌고 있었다. idle과
  // 동일하게 "이미 고정된 값이 있으면 그대로 둔다"로 통일한다.
  data.move = data.move || { clips: resolver.namesFor('move') };
  data.recall = { clips: resolver.namesFor('recall').length ? resolver.namesFor('recall') : resolver.namesFor('idle') };
  data.death = { clips: resolver.namesFor('death').length ? resolver.namesFor('death') : resolver.namesFor('idle') };
  data.respawn = { clips: resolver.namesFor('respawn').length ? resolver.namesFor('respawn') : resolver.namesFor('idle') };

  applySkillTimingDatabase(data, cid);

  return data;
}


// 챔피언별 클립 선택 연결 지점 CHAMPION_ACTION_DATA_HOOKS는 champion_ability_database.js 끝에 있다(200차).
