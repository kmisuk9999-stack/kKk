/* Unsent — engine.
   Pure functions: the reading of a draft, the rebuild, the predicted replies,
   the swaps, the plan. No DOM, no storage, no network — so test/run.html can
   check every rule without a single click.

   Nothing here is therapy or diagnosis. It is a writing desk with a rubric:
   it points at the sentence that will be heard as an accusation, says why,
   and offers a plainer one. */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ rules
     Each rule is a pattern people actually type, with the reason it backfires.
     `sev` is how much it costs the draft: 3 ends a conversation, 1 merely
     hardens it. */
  var RULES = [
    { id: 'absolute', label: 'Absolute words', sev: 2,
      hint: '"Always", "never", "every time" turn one evening into a pattern — and invite them to argue about the pattern instead of the evening.',
      re: /\b(always|never|every single time|every time|constantly|all the time|24\/7|not once)\b/gi },
    { id: 'mindread', label: 'Telling them what they think', sev: 3,
      hint: '"You don\'t care" states their intention as fact. They will defend the intention and never answer the need.',
      re: /\b(you (don'?t|do not|never) (care|listen|love|try|help|respect)|you just (want|like|don'?t)|you only (care|think|want)|you knew (that|it)|you know (that|it)|on purpose)\b/gi },
    { id: 'label', label: 'A label instead of an example', sev: 3,
      hint: '"Lazy" describes a person; what happened describes a moment. One can be fixed tonight, the other has to be denied first.',
      re: /\b(lazy|selfish|childish|immature|inconsiderate|useless|worthless|stupid|toxic|narcissist|narcissistic|dramatic|over-?sensitive|too sensitive|crazy|pathetic)\b/gi },
    { id: 'blame', label: 'Cause assigned', sev: 3,
      hint: '"You make me feel" hands them the controls to your feelings, and the conversation becomes a trial instead of a request.',
      re: /\b(you (make|made) me|because of you|your fault|you caused|thanks to you)\b/gi },
    { id: 'contempt', label: 'Contempt', sev: 3,
      hint: '"Whatever", "calm down", "grow up" end the conversation while pretending to continue it.',
      re: /\b(whatever|calm down|grow up|get over it|ridiculous|absurd|oh please|sure,? sure)\b/gi },
    { id: 'should', label: 'Shoulds', sev: 1,
      hint: '"You should" is a verdict; "would you be willing to" is an offer to negotiate.',
      re: /\b(you should|you shouldn'?t|you have to|you need to|you must)\b/gi },
    { id: 'whyq', label: '"Why don\'t you…?"', sev: 2,
      hint: 'A why-question about behaviour reads as a prosecution, not a question.',
      re: /\bwhy (don'?t|didn'?t|can'?t|won'?t|do|did) you\b/gi },
    { id: 'ultimatum', label: 'An ultimatum in a sentence', sev: 3,
      hint: '"Or else" buys compliance and loses the answer. If the limit is real, it belongs in its own conversation.',
      re: /\b(or else|last chance|i'?m done|we'?re done|i'?ll leave|that'?s it)\b/gi },
    { id: 'sarcasm', label: 'Sarcasm', sev: 2,
      hint: 'Sarcasm asks them to decode the anger instead of answering it.',
      re: /\b(great,? just great|nice of you|thanks a lot|wow,? ok|real mature)\b/gi }
  ];

  var SIGNALS = {
    numbers: /\b(twice|three times|four times|five times|once a week|every night|\d+\s?(times|minutes|hours|days|weeks|months))\b/gi,
    iStatement: /\bi (felt|feel|noticed|need|needed|want|wanted|was|am|ended up|found myself|kept|stopped|did|do|had|have|can|could|will|would|got|said|thought|took|made|went|sat|wrote|asked)\b/gi,
    request: /\b(would you|could you|can we|could we|next time|i'?d like|what i need|are you willing|would it work)\b/gi,
    room: /\b(what do you think|how does that land|does that match|am i reading|tell me|what would help|your side|did i miss|how do you see)\b/gi,
    offer: /\b(i can|i'?ll|my part|i will|i'?m willing|i could)\b/gi,
    hedge: /\b(i might be wrong|i could be|maybe i|i'?m not sure|correct me)\b/gi
  };

  function hits(text, re) {
    var m = String(text || '').match(re);
    return m ? m.length : 0;
  }

  /* Split without a lookbehind: an old Safari parses the whole file before it
     runs a line, so one unsupported pattern would take the desk down. */
  function sentences(text) {
    var raw = String(text || '');
    if (!raw.trim()) return [];
    var out = [];
    var paras = raw.split(/\n+/);
    for (var p = 0; p < paras.length; p++) {
      var t = paras[p].replace(/\s+/g, ' ').trim();
      if (t) out = out.concat(splitOne(t));
    }
    return out;
  }

  function splitOne(t) {
    var out = [], start = 0;
    for (var i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (ch === '.' || ch === '!' || ch === '?') {
        var end = i + 1;
        while (end < t.length && /["'”’)]/.test(t.charAt(end))) end++;
        var s = t.slice(start, end).trim();
        if (s.length > 1) out.push(s);
        start = end;
        i = end - 1;
      }
    }
    var rest = t.slice(start).trim();
    if (rest.length > 1) out.push(rest);
    return out;
  }

  function words(text) {
    var t = String(text || '').trim();
    return t ? t.split(/\s+/).length : 0;
  }

  function clamp(n) { return Math.max(0, Math.min(100, Math.round(n))); }

  function countWords(text) { return words(text); }

  /* --------------------------------------------------------------- analyse */
  function analyse(text) {
    var t = String(text || '');
    var flags = [];
    var penalty = 0;

    for (var i = 0; i < RULES.length; i++) {
      var r = RULES[i];
      var n = hits(t, r.re);
      if (!n) continue;
      var capped = Math.min(n, 3);
      penalty += capped * r.sev * 7;
      flags.push({ id: r.id, label: r.label, sev: r.sev, hits: n, hint: r.hint });
    }
    flags.sort(function (a, b) { return b.sev - a.sev || b.hits - a.hits; });

    var sents = sentences(t);
    var w = words(t);
    var iCount = hits(t, SIGNALS.iStatement);
    var youCount = (t.match(/\byou\b/gi) || []).length;
    var numberCount = hits(t, SIGNALS.numbers);
    var hasRequest = hits(t, SIGNALS.request) > 0;
    var hasShould = flags.some(function (f) { return f.id === 'should'; });
    var hasRoom = hits(t, SIGNALS.room) > 0;
    var hasOffer = hits(t, SIGNALS.offer) > 0;
    var hasHedge = hits(t, SIGNALS.hedge) > 0;
    var caps = (t.match(/\b[A-Z]{3,}\b/g) || []).length;
    var exclaims = (t.match(/!/g) || []).length;

    var facts = 100 - penalty + Math.min(numberCount * 6, 15);
    var ownership = iCount + youCount === 0 ? 40 : clamp(100 * iCount / (iCount + youCount));
    if (iCount === 0 && youCount > 0) ownership = 12;
    var ask = hasRequest ? 88 : hasShould ? 42 : 22;
    if (hasRequest && numberCount) ask += 10;
    var room = 38 + (hasRoom ? 22 : 0) + (hasOffer ? 16 : 0) + (hasHedge ? 14 : 0) + (/\?\s*$/.test(t.trim()) ? 10 : 0);
    if (flags.some(function (f) { return f.id === 'label' || f.id === 'mindread'; })) room -= 25;
    var temperature = 100 - penalty * 1.15 - (caps ? 14 : 0) - (exclaims > 1 ? 8 : 0);

    var scores = {
      facts: clamp(facts),
      ownership: clamp(ownership),
      ask: clamp(ask),
      room: clamp(room),
      temperature: clamp(temperature)
    };

    var total = clamp(scores.facts * 0.30 + scores.ownership * 0.20 + scores.ask * 0.20 +
      scores.room * 0.15 + scores.temperature * 0.15);

    var verdict = total >= 78 ? 'send' : total >= 58 ? 'pass' : total >= 36 ? 'attack' : 'wait';

    return {
      scores: scores,
      total: total,
      verdict: verdict,
      verdictLine: VERDICTS[verdict],
      flags: flags,
      words: w,
      sentences: sents.length,
      long: w > 180,
      signals: {
        iStatements: iCount,
        yous: youCount,
        numbers: numberCount,
        request: hasRequest,
        room: hasRoom,
        offer: hasOffer,
        hedge: hasHedge
      }
    };
  }

  var VERDICTS = {
    send: 'This reads as a request. Send it, or say it out loud — it is short enough for both.',
    pass: 'The need is in there; a line or two is still arguing. One more pass and it is ready.',
    attack: 'Most of this is about them rather than about what you need. It will be answered as an attack.',
    wait: 'This is a list of grievances. Write it, keep it, and send nothing tonight.'
  };

  function verdictOf(total) {
    return total >= 78 ? 'send' : total >= 58 ? 'pass' : total >= 36 ? 'attack' : 'wait';
  }

  /* --------------------------------------------------------------- readback */
  /* The one line that will be remembered: the sentence carrying the heaviest
     rule. Quoting it back is easier to act on than a score. */
  function readback(text) {
    var sents = sentences(text);
    var best = null;
    for (var i = 0; i < sents.length; i++) {
      var s = sents[i];
      var weight = 0, labels = [];
      for (var j = 0; j < RULES.length; j++) {
        var fresh = new RegExp(RULES[j].re.source, RULES[j].re.flags);
        if (fresh.test(s)) {
          weight += RULES[j].sev * 10;
          labels.push(RULES[j].label);
        }
      }
      if (labels.length && (!best || weight > best.weight)) best = { sentence: s, labels: labels, weight: weight };
    }
    if (!best) return null;
    return {
      sentence: best.sentence,
      labels: best.labels,
      why: 'This is the line they will quote back. ' + RULES.filter(function (r) {
        return best.labels.indexOf(r.label) !== -1;
      })[0].hint
    };
  }

  /* ----------------------------------------------------------------- swaps */
  /* Deliberately literal: each swap keeps the same complaint and changes only
     what is being asserted about the other person. */
  var SWAPS = [
    { re: /\byou always\b/gi, to: 'the last few times' },
    { re: /\byou never\b/gi, to: 'not once this week' },
    { re: /\byou (don'?t|do not) care\b/gi, to: 'it did not feel like it mattered to you' },
    { re: /\byou never listen\b/gi, to: 'I did not feel heard' },
    { re: /\byou (make|made) me\b/gi, to: 'I end up' },
    { re: /\byou should\b/gi, to: 'would you be willing to' },
    { re: /\byou have to\b/gi, to: 'I need you to' },
    { re: /\bcalm down\b/gi, to: 'I want to hear it' },
    { re: /\bgrow up\b/gi, to: 'this matters to me' },
    { re: /\bwhatever\b/gi, to: 'I do not know how to answer that' },
    { re: /\blazy\b/gi, to: 'it did not get done' },
    { re: /\bselfish\b/gi, to: 'it felt like my side was not in it' },
    { re: /\bbecause of you\b/gi, to: 'and I have been carrying it' },
    { re: /\byour fault\b/gi, to: 'and I need it to change' },
    { re: /\bwhy (don'?t|didn'?t|do|did) you\b/gi, to: 'what made it hard to' },
    { re: /\bevery time\b/gi, to: 'twice this week' },
    { re: /\balways\b/gi, to: 'often' },
    { re: /\bnever\b/gi, to: 'rarely' }
  ];

  function swap(text) {
    var out = String(text || '');
    var applied = [];
    for (var i = 0; i < SWAPS.length; i++) {
      var r = SWAPS[i];
      var m = out.match(r.re);
      if (!m) continue;
      out = out.replace(r.re, r.to);
      applied.push({ from: m[0], to: r.to, count: m.length });
    }
    return { text: out, applied: applied };
  }

  /* --------------------------------------------------------------- tighten */
  var FILLER = /\b(just|actually|honestly|literally|basically|kind of|sort of|obviously|to be fair|i mean|you know)\b[ ,]*/gi;

  function tighten(text) {
    return String(text || '')
      .replace(FILLER, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([.,!?])/g, '$1')
      .trim();
  }

  /* ---------------------------------------------------------------- rebuild */
  /* Four parts, in the order a person can actually hear them: the moment, what
     it did, what would help, and what I will do. Nothing is invented — every
     clause is the user's own words, only arranged. */
  function rebuild(parts) {
    parts = parts || {};
    var when = String(parts.when || '').trim().replace(/[.!?]+$/, '');
    var impact = String(parts.impact || '').trim().replace(/[.!?]+$/, '');
    var need = String(parts.need || '').trim().replace(/[.!?]+$/, '');
    var offer = String(parts.offer || '').trim().replace(/[.!?]+$/, '');
    var askThem = String(parts.askThem || '').trim().replace(/[.!?]+$/, '');

    if (!when && !impact && !need) return '';

    var lines = [];
    if (when && impact) lines.push(sentenceStart(when) + ', ' + lc(impact) + '.');
    else if (when) lines.push(sentenceStart(when) + ', it stayed with me.');
    else if (impact) lines.push('What has been sitting with me: ' + lc(impact) + '.');

    if (need) lines.push('What I need next time is ' + lc(need) + '.');
    if (offer) lines.push('My part: I can ' + lc(offer) + '.');
    lines.push(askThem ? 'Can you tell me ' + lc(askThem) + '?' : 'Can you tell me how that lands for you?');
    return lines.join(' ');
  }

  /* A moment often starts with its own time word — "last night", "on Tuesday",
     "after the call". Those read as a sentence on their own; anything else gets
     a "When" in front of it. */
  var TIME_START = /^(last|this|yesterday|today|tonight|on|at|in|during|when|after|before|the other|every|one|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;

  function sentenceStart(when) {
    var w = String(when || '').trim().replace(/[.!?]+$/, '');
    if (TIME_START.test(w)) return w.charAt(0).toUpperCase() + w.slice(1);
    return 'When ' + lc(w);
  }

  function lc(s) {
    s = String(s || '');
    if (!s) return '';
    /* keep "I" and acronyms as typed; lower only a leading capital word */
    if (/^I\b/.test(s) || /^[A-Z]{2,}/.test(s)) return s;
    return s.charAt(0).toLowerCase() + s.slice(1);
  }

  /* --------------------------------------------------------------- predict */
  /* Three replies cover almost every hard message: the defence, the shrug and
     the counter-attack. Each comes with the line that keeps the conversation
     where it was meant to be. */
  var REPLIES = {
    defence: {
      title: 'The defence',
      sounds: '"I do help. I did it on Tuesday, actually."',
      because: 'A label or a "you always" gives them a fact to dispute. They will win the fact and miss the point.',
      next: 'You are right that Tuesday happened — that is not what I am talking about. I am talking about how the last month felt from where I was standing.',
      avoid: 'Do not argue the Tuesday. Repeat the month, once.'
    },
    shrug: {
      title: 'The shrug',
      sounds: '"Okay. Sorry." — and nothing changes.',
      because: 'A message about their character has no request in it, so the cheapest way out is an apology with no next step.',
      next: 'I do not need an apology right now. I need one thing to be different next week — can we name it?',
      avoid: 'Do not accept "sorry" as the answer if the thing you came for is a change.'
    },
    counter: {
      title: 'The counter-attack',
      sounds: '"So everything is my fault. What about the time you—"',
      because: 'Blame in the message is an invitation to a scoreboard. Someone will always be able to read the old numbers.',
      next: 'I am not keeping a list and I am not saying it is all you. I am saying this one thing is not working, and I want to fix it with you.',
      avoid: 'Do not take the bait and defend the old story. Bring it back to this week.'
    },
    negotiate: {
      title: 'The negotiation',
      sounds: '"What exactly do you want me to do?"',
      because: 'A clear request gets treated as a proposal. That is a good sign — it means they are working on it.',
      next: 'Two things: the dishes on the nights I cook, and a heads-up when you are going to be late. That is it.',
      avoid: 'Do not add a third thing. A list that grows reads as a trap.'
    },
    honest: {
      title: 'The honest answer',
      sounds: '"I did not realise it felt like that."',
      because: 'A message about a moment, not a person, leaves room for them to be surprised instead of cornered.',
      next: 'That helps to hear. What would make it easier on your side?',
      avoid: 'Do not rush past it to the next complaint. Let the answer sit.'
    }
  };

  function predict(text, opts) {
    opts = opts || {};
    var a = opts.scores || analyse(text);
    var flags = a.flags.map(function (f) { return f.id; });
    var out = [];

    if (flags.indexOf('label') !== -1 || flags.indexOf('absolute') !== -1) out.push(REPLIES.defence);
    if (flags.indexOf('mindread') !== -1) out.push(REPLIES.shrug);
    if (flags.indexOf('blame') !== -1 || flags.indexOf('ultimatum') !== -1) out.push(REPLIES.counter);
    if (a.signals.request) out.push(REPLIES.negotiate);
    if (!out.length) out.push(REPLIES.shrug);
    out.push(a.total >= 58 ? REPLIES.honest : REPLIES.counter);

    var seen = {}, res = [];
    for (var i = 0; i < out.length && res.length < 3; i++) {
      if (seen[out[i].title]) continue;
      seen[out[i].title] = 1;
      res.push(out[i]);
    }
    return res;
  }

  /* ---------------------------------------------------------------- medium */
  /* Where to have the conversation. Text is the wrong medium for anything with
     a temperature, and a call is the wrong medium for a list of specifics. */
  function medium(input) {
    input = input || {};
    var intensity = input.intensity == null ? 50 : input.intensity;
    var goal = input.goal || 'heard';
    var who = input.who || 'partner';

    if (who === 'coworker') {
      return { where: 'A short meeting, with three lines written down first',
        why: 'Work conversations need a record and a room. Write the three lines, say them, and send the same three lines afterwards so nothing is remembered differently.' };
    }
    if (intensity >= 65) {
      return { where: 'In person, tonight or tomorrow — not in a message',
        why: 'At this temperature the words matter less than the face they are said with. A message this hot gets read in the worst available voice, and that voice is not yours.' };
    }
    if (goal === 'decide') {
      return { where: 'In person, with one question and two options',
        why: 'A decision needs to end with a sentence you both said out loud. Written, it becomes a proposal to be reviewed forever.' };
    }
    if (goal === 'change') {
      return { where: 'A call, or a note read out loud',
        why: 'One specific change survives a call; a list of specifics survives a written note. Pick the smaller of the two — a request that fits in one sentence is a request that gets answered.' };
    }
    if (intensity <= 30) {
      return { where: 'A message is fine — a short one',
        why: 'There is no heat in this yet, and writing it keeps it to the point. Give them time to answer instead of asking for a reply tonight.' };
    }
    return { where: 'A call, or a message you read out loud before sending',
      why: 'Reading a message aloud is the cheapest test there is: the sentence you cannot say out loud is the sentence that will be misunderstood.' };
  }

  /* ------------------------------------------------------------------ plan */
  var OPENERS = {
    partner: 'Can we talk about something small before it gets bigger?',
    parent: 'I want to say something to you that I have been putting off.',
    sibling: 'Can I say one thing without it turning into the usual?',
    friend: 'This is awkward to bring up, so I will just bring it up.',
    coworker: 'I would like ten minutes on something that happened this week.',
    child: 'I want to talk about something you did, and I am not angry.',
    other: 'Can I say one thing, and then hear yours?'
  };

  function opener(who) {
    return OPENERS[who] || OPENERS.other;
  }

  function plan(input) {
    input = input || {};
    var text = input.draft || '';
    var a = analyse(text);
    var m = medium({ intensity: a.scores.temperature, goal: input.goal, who: input.who });
    return {
      who: input.who || 'partner',
      goal: input.goal || 'heard',
      opener: opener(input.who),
      message: text,
      scores: a.scores,
      total: a.total,
      verdict: a.verdict,
      verdictLine: a.verdictLine,
      lines: sentences(input.parts ? rebuild(input.parts) : ''),
      replies: predict(text, { scores: a }),
      where: m.where,
      why: m.why,
      exit: 'If it starts to go in circles, say: "I want to finish this properly — can we pick it up tomorrow at the same time?" Then stop. Leaving a hard conversation once, on purpose, is not the same as avoiding it.',
      notToBring: notToBring(a)
    };
  }

  function notToBring(a) {
    var list = [];
    var ids = a.flags.map(function (f) { return f.id; });
    if (ids.indexOf('absolute') !== -1) list.push('The word "always" — one evening is not a pattern, and the pattern is the part they can argue with.');
    if (ids.indexOf('label') !== -1) list.push('Any word that describes them as a person. Bring the thing that happened instead.');
    if (ids.indexOf('blame') !== -1) list.push('"You made me feel" — bring how it landed, not who caused it.');
    if (ids.indexOf('contempt') !== -1) list.push('The tone that ends a sentence before it starts. If it is not sayable kindly, it is not sayable yet.');
    if (ids.indexOf('ultimatum') !== -1) list.push('The ultimatum. A limit belongs in its own conversation, not as punctuation.');
    if (!list.length) list.push('Nothing. There is no ammunition in this draft — keep it that way when you say it.');
    return list;
  }

  /* --------------------------------------------------------------- history */
  function draftTitle(text) {
    var t = sentences(tighten(String(text || '')))[0] || '';
    t = t.replace(/\s+/g, ' ').trim();
    return t.length > 64 ? t.slice(0, 61).replace(/\s\S*$/, '') + '…' : t || 'Untitled draft';
  }

  root.UnsentCore = {
    version: '20261216a',
    RULES: RULES,
    SIGNALS: SIGNALS,
    VERDICTS: VERDICTS,
    REPLIES: REPLIES,
    hits: hits,
    sentences: sentences,
    words: words,
    analyse: analyse,
    verdictOf: verdictOf,
    readback: readback,
    swap: swap,
    tighten: tighten,
    rebuild: rebuild,
    sentenceStart: sentenceStart,
    lc: lc,
    predict: predict,
    medium: medium,
    opener: opener,
    plan: plan,
    notToBring: notToBring,
    draftTitle: draftTitle
  };
})(this);
