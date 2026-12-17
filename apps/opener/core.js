/* ------------------------------------------------------------------
   Opener — core engine (original, dependency-free, no network).

   It reads the words a person wrote on a dating profile and answers
   one question: what can a stranger actually reply to?

   Nothing here is AI and nothing leaves the tab. Six kinds of concrete
   "handle" are looked for (a time or number, a name or place, a choice,
   a claim, a story, a question), forty-odd clichés are flagged with a
   concrete swap, and the bio builder only rearranges words the person
   typed in. It is a heuristic on text, not a judgement of a person.

   Exported as `OpenerCore` in the browser and as a CommonJS module for
   the test runner in node.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OpenerCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LIMITS = { tinder: 500, bumble: 300, hinge: 150 };

  /* ---------- small text helpers ---------- */

  function str(s) { return s == null ? "" : String(s); }

  function norm(s) {
    return str(s).replace(/\s+/g, " ").replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').trim();
  }

  function charCount(s) {
    // Count code points the way an app counter does for ordinary text.
    var t = str(s);
    if (typeof Array.from === "function") return Array.from(t).length;
    return t.length;
  }

  function wordCount(s) {
    var t = norm(s);
    if (!t) return 0;
    return t.split(" ").length;
  }

  function stripEnd(s) {
    return str(s).replace(/^[\s"'“”‘’]+|[\s.!?。！？"'“”‘’]+$/g, "").replace(/\s+/g, " ").trim();
  }

  function escapeHtml(s) {
    return str(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ---------- clichés: forty-odd lines that fit four million people ---------- */

  /* Each entry: English pattern + Korean pattern, a label, and a swap
     that asks for the one concrete detail only the writer has. */
  var CLICHES = [
    { id: "laugh", re: /\blove (?:to|2) laugh|love (?:a good )?laugh|laugh(?:ing)? (?:is|are) (?:my|our) favou?rite/i, reKo: /잘\s*웃(?:는|고|어요|습니다)|웃긴\s*거\s*좋아|유머\s*(?:감각|있는)|유머러스/,
      termEn: "love to laugh", termKo: "잘 웃는", swapEn: "Name the last thing that actually made you laugh out loud.", swapKo: "최근에 소리 내어 웃긴 일 하나를 적어 보세요." },
    { id: "partner", re: /\bpartner in crime\b/i, reKo: /파트너|공범|둘도\s*없는\s*친구/,
      termEn: "partner in crime", termKo: "파트너", swapEn: "Name one thing you would actually do together on a Tuesday.", swapKo: "화요일에 같이 할 일 하나를 구체적으로 적어 보세요." },
    { id: "workhard", re: /\bwork hard[, ]+play hard\b/i, reKo: /일할\s*땐\s*일|놀\s*땐\s*놀/,
      termEn: "work hard, play hard", termKo: "일할 땐 일, 놀 땐 놀", swapEn: "Say what you do on the Friday night after a long week.", swapKo: "힘든 한 주가 끝난 금요일 밤에 뭘 하는지 적어 보세요." },
    { id: "sarcasm", re: /\bfluent in (?:sarcasm|movie quotes|sarcasm and)\b|\bsarcastic\b/i, reKo: /팩폭|말빨|드립\s*좋아|시니컬/,
      termEn: "fluent in sarcasm", termKo: "말빨 좋은", swapEn: "Give one line you would actually say out loud, not a label.", swapKo: "성격을 이름 붙이지 말고, 실제로 하는 말 한마디를 적어 보세요." },
    { id: "goodvibes", re: /\bgood vibes(?: only)?\b/i, reKo: /좋은\s*기운|긍정\s*바이브|굿\s*바이브/,
      termEn: "good vibes only", termKo: "좋은 기운", swapEn: "Say what a good Sunday looks like, with one place in it.", swapKo: "좋은 일요일이 어떤 모습인지, 장소 하나를 넣어 적어 보세요." },
    { id: "nodrama", re: /\bno drama\b/i, reKo: /노\s*드라마|드라마\s*없는|평화\s*주의/,
      termEn: "no drama", termKo: "노 드라마", swapEn: "Say what you do to keep a week calm — one habit, named.", swapKo: "한 주를 차분하게 보내는 방식을 하나만 적어 보세요." },
    { id: "positive", re: /\bpositive (?:vibes|person|energy|attitude)\b|\balways smiling\b/i, reKo: /긍정적(?:인|이고)|밝은\s*성격|항상\s*웃/,
      termEn: "positive vibes", termKo: "긍정적인", swapEn: "Replace the adjective with the thing that put you in a good mood this week.", swapKo: "형용사 대신 이번 주에 기분이 좋아진 일을 적어 보세요." },
    { id: "bestfriend", re: /\b(?:looking for|seeking) (?:my )?(?:best friend|person|soulmate|the one)\b|\bmy person\b/i, reKo: /운명|소울메이트|평생\s*친구|내\s*사람/,
      termEn: "looking for my person", termKo: "운명적인 사람", swapEn: "Say what the two of you would be doing on a normal Wednesday.", swapKo: "평범한 수요일에 둘이 뭘 하고 있을지 적어 보세요." },
    { id: "family", re: /\bfamily (?:is everything|first|means everything|comes first)\b/i, reKo: /가족이\s*(?:제일|최고|전부|우선)|가족\s*사랑/,
      termEn: "family is everything", termKo: "가족이 제일", swapEn: "Name one tradition your family actually keeps.", swapKo: "집에서 실제로 지키는 전통이 하나 있다면 적어 보세요." },
    { id: "foodie", re: /\bfoodie\b|\blove (?:good )?food\b|\bfood lover\b|\blove (?:to )?eat(?:ing)?\b/i, reKo: /먹방|먹부림|음식\s*좋아|먹는\s*걸\s*좋아|미식가|맛집\s*(?:탐방|투어|기행|돌이|다녀|좋아)/,
      termEn: "foodie", termKo: "먹는 걸 좋아", swapEn: "Name the dish and the place — the one you would order for a friend.", swapKo: "친구에게 시켜 줄 한 접시를, 가게 이름과 함께 적어 보세요." },
    { id: "travel", re: /\blove (?:to )?travel(?:l?ing)?\b|\btravel lover\b|\bwanderlust\b|\blove (?:to )?explor(?:e|ing)\b|\badventurous\b/i, reKo: /여행\s*(?:좋아|을\s*좋아|다니|가(?:요|고)|광)|여행러|방랑|어디든\s*가/,
      termEn: "love to travel", termKo: "여행 좋아해요", swapEn: "Name the last place you went and one thing you would go back for.", swapKo: "최근 다녀온 곳 하나와, 다시 가고 싶은 이유 하나를 적어 보세요." },
    { id: "outdoors", re: /\blove (?:the )?outdoors\b|\bhiker\b|\blove hiking\b/i, reKo: /등산\s*(?:좋아|다님|러)|아웃도어|자연\s*좋아/,
      termEn: "love the outdoors", termKo: "자연 좋아", swapEn: "Name the trail, the hill or the coast — and how long it takes.", swapKo: "어느 산인지, 어느 해안인지, 얼마나 걸리는지 적어 보세요." },
    { id: "gym", re: /\bgym (?:rat|rat at heart)\b|\blove (?:the )?gym\b|\bfitness (?:lover|addict|enthusiast)\b/i, reKo: /헬스\s*(?:좋아|매니아|3대|고수)|운동\s*(?:좋아|매일|열심히|하는)/,
      termEn: "love the gym", termKo: "운동 좋아해요", swapEn: "Name your lift, your class or your route, with one number.", swapKo: "하는 운동 하나와 숫자 하나(무게, 거리, 횟수)를 적어 보세요." },
    { id: "netflix", re: /\bnetflix\b|\bbinge[- ]watch/i, reKo: /넷플릭스|정주행|드라마\s*(?:좋아|보기)|영화\s*(?:좋아|보기)/,
      termEn: "Netflix", termKo: "넷플릭스", swapEn: "Name the show you would make someone watch tonight.", swapKo: "오늘 밤 꼭 보여 주고 싶은 작품 하나를 적어 보세요." },
    { id: "coffee", re: /\bcoffee (?:lover|addict)\b|\blove coffee\b|\bcoffee first\b/i, reKo: /커피\s*(?:좋아|러|없인|한잔)|카페\s*(?:좋아|투어|가기)/,
      termEn: "coffee lover", termKo: "커피 좋아해요", swapEn: "Name your order and the place that makes it best.", swapKo: "늘 마시는 한 잔과, 그걸 제일 잘하는 집을 적어 보세요." },
    { id: "wine", re: /\bwine (?:lover|person|and dine)\b|\blove wine\b/i, reKo: /와인\s*(?:좋아|러|한잔)/,
      termEn: "wine lover", termKo: "와인 좋아해요", swapEn: "Name the bottle you keep buying, or the bar you take people to.", swapKo: "자꾸 사게 되는 술이나 데려가고 싶은 곳 하나를 적어 보세요." },
    { id: "dog", re: /\bdog (?:mom|dad|lover)\b|\blove dogs\b|\bmy (?:dog|puppy)\b/i, reKo: /강아지\s*(?:좋아|러|맘|바보)|반려견|댕댕이/,
      termEn: "dog lover", termKo: "강아지 좋아해요", swapEn: "Name the dog and one thing it does that makes you laugh.", swapKo: "강아지 이름과, 웃긴 버릇 하나를 적어 보세요." },
    { id: "cat", re: /\bcat (?:mom|dad|lover)\b|\blove cats\b|\bmy cat\b/i, reKo: /고양이\s*(?:좋아|러|맘|바보)|냥냥이|냥집사/,
      termEn: "cat lover", termKo: "고양이 좋아해요", swapEn: "Name the cat and one thing it actually does.", swapKo: "고양이 이름과, 실제로 하는 짓 하나를 적어 보세요." },
    { id: "easy", re: /\beasy[- ]?going\b/i, reKo: /성격\s*좋은|편한\s*사람|무던한|무난한/,
      termEn: "easy going", termKo: "성격 좋은", swapEn: "Say what you do when plans change at the last minute.", swapKo: "약속이 갑자기 틀어지면 어떻게 하는지 적어 보세요." },
    { id: "loyal", re: /\bloyal\b/i, reKo: /의리|한\s*눈\s*팔지|변치\s*않는/,
      termEn: "loyal", termKo: "의리 있는", swapEn: "Tell one small story that shows it instead of naming it.", swapKo: "성격을 이름 붙이지 말고, 그걸 보여 주는 짧은 일화 하나를 적어 보세요." },
    { id: "honest", re: /\bhonest\b/i, reKo: /솔직한|솔직하고|거짓말\s*안/,
      termEn: "honest", termKo: "솔직한", swapEn: "Describe the last time honesty got you into a funny spot.", swapKo: "솔직해서 웃겼던 일 하나를 적어 보세요." },
    { id: "ambitious", re: /\b(?:hard[- ]?working|ambitious|driven|goal[- ]oriented|passionate)\b/i, reKo: /열심히\s*사는|야망|성실한|열정적|패기|목표/,
      termEn: "ambitious", termKo: "열정적인", swapEn: "Name the thing you are building outside work this year.", swapKo: "올해 일 밖에서 만들고 있는 것을 하나 적어 보세요." },
    { id: "spontaneous", re: /\bspontaneous\b/i, reKo: /즉흥적|즉흥|발길\s*닿는/,
      termEn: "spontaneous", termKo: "즉흥적인", swapEn: "Name the last plan you threw together in an afternoon.", swapKo: "지난번 반나절 만에 벌인 일 하나를 적어 보세요." },
    { id: "askme", re: /\bask me anything\b|\bjust ask\b|\bhere for a good time\b|\bhere for the right reasons\b/i, reKo: /아무거나\s*물어|질문\s*환영|궁금하면\s*물어/,
      termEn: "ask me anything", termKo: "아무거나 물어보세요", swapEn: "Do not ask them to write the opener — put one fact here for them.", swapKo: "상대가 첫마디를 쓰게 하지 말고, 사실 하나를 먼저 놓아 주세요." },
    { id: "badbio", re: /\b(?:bad|terrible|awful) at (?:writing )?(?:these|bios?|this)\b|\bnot good at bios?\b/i, reKo: /글\s*재주|소개(?:가|글)\s*어려|글을\s*못/,
      termEn: "bad at bios", termKo: "글 재주가 없어서", swapEn: "Skip the apology; write the fact you were about to hide behind it.", swapKo: "변명은 빼고, 그 뒤에 숨기려던 사실을 적어 보세요." },
    { id: "makelaugh", re: /\bmake me laugh\b|\btell me a joke\b/i, reKo: /날\s*웃겨|웃게\s*해|재밌는\s*사람/,
      termEn: "make me laugh", termKo: "날 웃겨 줄", swapEn: "Put the thing you find funny here; let them judge.", swapKo: "내가 웃긴다고 생각하는 걸 여기 직접 적어 보세요." },
    { id: "someonewho", re: /\blooking for someone (?:who|real|genuine|honest)\b/i, reKo: /진실된\s*사람|진심인\s*사람|착한\s*사람|좋은\s*사람 찾/,
      termEn: "looking for someone who", termKo: "좋은 사람 찾아요", swapEn: "Name the one shared thing you would want a first date to test.", swapKo: "첫 데이트에서 확인해 보고 싶은 것 하나를 적어 보세요." },
    { id: "gowithflow", re: /\blet'?s see where (?:it|this) goes\b|\bgo with the flow\b|\bno expectations\b/i, reKo: /흘러가는\s*대로|가볍게\s*만나|부담\s*없는/,
      termEn: "go with the flow", termKo: "흘러가는 대로", swapEn: "Say the one thing you do want — a drink, a walk, a real try.", swapKo: "원하는 것 하나를 적어 보세요. 한잔, 산책, 아니면 진지한 시작." },
    { id: "swiperight", re: /\bswipe right if\b|\bswipe left if\b/i, reKo: /오른쪽\s*스와이프|왼쪽\s*스와이프/,
      termEn: "swipe right if", termKo: "오른쪽으로 스와이프", swapEn: "Turn the condition into one thing you would actually do on a date.", swapKo: "조건 대신 데이트에서 실제로 할 일 하나를 적어 보세요." },
    { id: "bestlife", re: /\bliving my best life\b|\blive[, ]+laugh[, ]+love\b|\bliving life to the fullest\b/i, reKo: /인생\s*즐기|오늘도\s*행복|매일이\s*여행/,
      termEn: "living my best life", termKo: "인생 즐기며 살아요", swapEn: "Name what you did last weekend, in five to eight words.", swapKo: "지난 주말에 한 일을 다섯 단어로 적어 보세요." },
    { id: "sunday", re: /\bsunday (?:morning|funday)s?\b|\blazy (?:sunday|weekend)s?\b/i, reKo: /일요일\s*(?:아침|오후)|일요일엔\s*(?:집|푹|쉬)|주말엔\s*집에서|집에서\s*푹/,
      termEn: "lazy Sunday", termKo: "일요일엔 집에서", swapEn: "Name the coffee, the show or the park that makes it a Sunday.", swapKo: "그 일요일을 만드는 커피, 드라마, 공원을 하나만 적어 보세요." },
    { id: "friends", re: /\bmy friends (?:are|mean) everything\b|\blove my friends\b/i, reKo: /친구가\s*(?:제일|전부|최고)|우정/,
      termEn: "my friends mean everything", termKo: "친구가 제일", swapEn: "Describe the group in one specific, funny line.", swapKo: "그 친구들을 한 문장으로 웃기게 소개해 보세요." },
    { id: "tall", re: /\btall (?:guy|girl|guy here)\b/i, reKo: /키\s*(?:큰|가\s*큰)|장신/,
      termEn: "tall guy", termKo: "키 큰", swapEn: "Add the thing people actually mention after the height.", swapKo: "키 말고, 사람들이 실제로 기억하는 특징을 적어 보세요." },
    { id: "chill", re: /\bchill (?:guy|girl|person|vibes)\b|\bdown to earth\b/i, reKo: /쿨한|털털한|착하고\s*편한|다정한/,
      termEn: "chill person", termKo: "털털한", swapEn: "Show it: name the last thing that did not bother you.", swapKo: "그걸 보여 주세요. 지난번에 신경 안 쓴 일 하나를 적어 보세요." },
    { id: "world", re: /\blove (?:to )?explore the world\b|\bsee the world\b|\bpassport ready\b/i, reKo: /세계\s*여행|세계일주|지구\s*한\s*바퀴/,
      termEn: "see the world", termKo: "세계 여행", swapEn: "Name the next passport stamp and what you would eat there.", swapKo: "다음에 찍고 싶은 도장과, 거기서 먹고 싶은 걸 적어 보세요." },
    { id: "movies", re: /\blove (?:watching )?movies\b|\bmovie buff\b/i, reKo: /영화\s*(?:마니아|광|러|좋아)|드라마\s*러|영화관/,
      termEn: "love movies", termKo: "영화 좋아해요", swapEn: "Name one film you would put on for a second date.", swapKo: "두 번째 데이트에서 같이 볼 작품 하나를 적어 보세요." },
    { id: "music", re: /\blove music\b|\bmusic (?:lover|is life)\b|\banything with a good beat\b/i, reKo: /음악\s*(?:좋아|사랑|러)|노래\s*좋아|음악은\s*내\s*삶/,
      termEn: "music lover", termKo: "음악 좋아해요", swapEn: "Name the album you would put on to win someone over.", swapKo: "누군가를 설득하고 싶을 때 트는 앨범 하나를 적어 보세요." },
    { id: "hobbylist", re: /\b(?:hiking|travel|gym|coffee|food|movies|music)\s*[,/]\s*(?:hiking|travel|gym|coffee|food|movies|music)\b/i, reKo: /취미\s*[:：]|취미는/,
      termEn: "a list of hobbies", termKo: "취미 나열", swapEn: "Keep one item from the list and add a date and a place.", swapKo: "목록에서 하나만 남기고, 날짜와 장소를 붙여 보세요." },
    { id: "cooking", re: /\blove (?:to )?cook(?:ing)?\b|\bfood is my love language\b/i, reKo: /요리\s*(?:좋아|러|하는)|음식이\s*내\s*사랑/,
      termEn: "love cooking", termKo: "요리 좋아해요", swapEn: "Name the one dish you make without looking at a recipe.", swapKo: "레시피 없이 만드는 요리 하나를 적어 보세요." },
    { id: "reading", re: /\bbookworm\b|\blove reading\b|\bavid reader\b|\breading is my (?:passion|life)\b/i, reKo: /독서|책\s*좋아|책벌레/,
      termEn: "love reading", termKo: "독서 좋아해요", swapEn: "Name the last book you finished and the one line you would tell a friend.", swapKo: "최근에 다 읽은 책 하나와, 친구에게 하고 싶은 한마디를 적어 보세요." }
  ];

  function clicheScan(text, lang) {
    var t = str(text);
    var out = [];
    if (!t) return out;
    for (var i = 0; i < CLICHES.length; i++) {
      var c = CLICHES[i];
      var mEn = c.re.exec(t);
      var mKo = c.reKo.exec(t);
      // Reset lastIndex on global patterns (none are global, but be safe).
      if (c.re.lastIndex) c.re.lastIndex = 0;
      if (c.reKo.lastIndex) c.reKo.lastIndex = 0;
      if (mEn || mKo) {
        var matched = mEn ? mEn[0] : mKo[0];
        out.push({
          id: c.id,
          term: lang === "ko" ? c.termKo : c.termEn,
          matched: matched,
          swap: lang === "ko" ? c.swapKo : c.swapEn
        });
      }
    }
    return out;
  }

  /* ---------- handles: six kinds of line a stranger can grab ---------- */

  var SIGNAL_ORDER = ["time", "proper", "choice", "claim", "story", "question"];
  var VAGUE_KO = ["집", "회사", "학교", "카페", "맛집", "여행", "운동", "친구", "가족", "영화", "음악", "책", "커피", "동네", "여기", "거기", "저기"];
  var NOT_PROPER_EN = {
    I: 1, "I'm": 1, "I've": 1, "I'd": 1, "I'll": 1, My: 1, The: 1, A: 1, An: 1, And: 1, But: 1, Or: 1, So: 1,
    If: 1, When: 1, It: 1, "It's": 1, This: 1, That: 1, There: 1, They: 1, We: 1, "We'll": 1, You: 1, He: 1, She: 1,
    Just: 1, Also: 1, Not: 1, No: 1, Yes: 1, Maybe: 1, Honestly: 1, Actually: 1, Ask: 1, Normal: 1, Small: 1,
    Could: 1, Some: 1, One: 1, Twice: 1, Every: 1, Most: 1, Best: 1, Worst: 1, On: 1, In: 1, At: 1, For: 1, To: 1,
    Of: 1, With: 1, From: 1, After: 1, Before: 1, What: 1, Who: 1, Why: 1, How: 1, Where: 1, Once: 1, My: 1,
    Two: 1, Three: 1, Ten: 1, Not: 1, Never: 1, Always: 1, Usually: 1, Then: 1, Than: 1, Down: 1, Up: 1, Out: 1,
    About: 1, Because: 1, Between: 1, Into: 1, Over: 1, Under: 1, Only: 1, Even: 1, Still: 1, Yet: 1, Both: 1
  };

  function hasProper(line, lang) {
    if (lang === "ko") {
      var re = /([가-힣A-Za-z]{2,})(에서|으로|한테|이랑|랑)/g;
      var m;
      while ((m = re.exec(line))) {
        if (VAGUE_KO.indexOf(m[1]) === -1) return true;
      }
      if (/[A-Za-z]{3,}/.test(line)) return true;
      return false;
    }
    var tokens = line.split(/\s+/);
    for (var i = 1; i < tokens.length; i++) {
      var w = tokens[i].replace(/^[("“]+|[)"”.,!?;:]+$/g, "");
      if (/^[A-Z][a-z]{1,}/.test(w) && !NOT_PROPER_EN[w]) return true;
    }
    return false;
  }

  function lineSignals(line, lang) {
    var t = str(line);
    var s = [];
    if (!t.trim()) return s;

    // time / number
    if (/\d/.test(t) ||
      /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays)\b/i.test(t) ||
      /\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(t) ||
      /\b(?:midnight|noon|o'clock|am|pm|weekend|tonight|tomorrow)\b/i.test(t) ||
      /(?:월요일|화요일|수요일|목요일|금요일|토요일|일요일|새벽|아침|점심|저녁|밤|주말|\d+\s*시|\d+\s*분)/.test(t)) {
      s.push("time");
    }

    // a name or place
    if (hasProper(t, lang)) s.push("proper");

    // a choice
    if (/\b(?:or|versus|vs\.?|instead of|rather than)\b/i.test(t) || /(?:아니면|또는|말고|보다|vs)/i.test(t)) {
      s.push("choice");
    }

    // a claim or opinion
    if (/\b(?:best|worst|overrated|underrated|hate|can't stand|cannot stand|never|always|should|shouldn't|believe|argue|favorite|favourite|refuse|wrong|convince|swear by|die on|opinions?|proper)\b/i.test(t) ||
      /(?:최고|최악|제일|가장|별로|싫어|싫다|절대|무조건|주장|취향|틀렸|라고\s*생각|인정|진심)/.test(t)) {
      s.push("claim");
    }

    // a story hook
    if (/\b(?:ask me about|the time|once|last (?:week|month|year|summer|winter|night|weekend)|ended up|happened|story|when I was|grew up|backstory)\b/i.test(t) ||
      /(?:물어봐|물어보세요|그때|한번은|있었는데|얘기|이야기|다녀왔|가\s*봤|해\s*봤|겪었|일어난|스토리)/.test(t)) {
      s.push("story");
    }

    // a question
    if (/[?？]/.test(t)) s.push("question");

    return s;
  }

  function splitLines(text) {
    var raw = str(text).replace(/\r\n?/g, "\n").split(/\n+/);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var line = raw[i].trim();
      if (!line) continue;
      // Each sentence is judged on its own: one line can be wallpaper,
      // the next a handle, and the score should see the difference.
      var parts = line.replace(/([.!?。！？])\s+/g, "$1\u0001").split("\u0001");
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j].trim();
        if (p) out.push(p);
      }
    }
    return out;
  }

  var BANDS = [
    { key: "wallpaper", min: 0, max: 24, en: "Wallpaper", ko: "배경지" },
    { key: "partly", min: 25, max: 49, en: "Partly there", ko: "반쯤" },
    { key: "ready", min: 50, max: 74, en: "Easy to reply to", ko: "답장하기 쉬움" },
    { key: "magnet", min: 75, max: 100, en: "Hard to ignore", ko: "지나치기 어려움" }
  ];

  function bandOf(score) {
    for (var i = 0; i < BANDS.length; i++) if (score >= BANDS[i].min && score <= BANDS[i].max) return BANDS[i];
    return BANDS[0];
  }

  function auditBio(text, lang) {
    lang = lang === "ko" ? "ko" : "en";
    var t = str(text);
    var chars = charCount(t);
    var words = wordCount(t);
    var lines = splitLines(t);
    var cliches = clicheScan(t, lang);
    var lineObjs = [];
    var marks = { time: 0, proper: 0, choice: 0, claim: 0, story: 0, question: 0 };
    var handleLines = 0, totalSignals = 0, clicheLines = 0;

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var sig = lineSignals(line, lang);
      var cl = clicheScan(line, lang);
      for (var j = 0; j < sig.length; j++) { marks[sig[j]] += 1; totalSignals += 1; }
      var isHandle = sig.length > 0;
      if (isHandle) handleLines += 1;
      if (cl.length) clicheLines += 1;
      var kind = isHandle ? "handle" : (cl.length ? "cliche" : "plain");
      var swaps = [];
      for (var k = 0; k < cl.length; k++) {
        if (!swaps.some(function (x) { return x.id === cl[k].id; })) {
          swaps.push({ id: cl[k].id, term: cl[k].term, swap: cl[k].swap });
        }
      }
      lineObjs.push({ text: line, signals: sig, cliches: cl, kind: kind, swaps: swaps });
    }

    var handleRatio = lines.length ? handleLines / lines.length : 0;
    var raw = 50 * handleRatio +
      6 * Math.min(totalSignals, 5) +
      (marks.question > 0 ? 6 : 0) +
      (marks.choice > 0 ? 4 : 0) +
      8 * Math.min(1, words / 35) +
      (lines.length >= 3 ? 4 : 0) -
      3 * Math.min(cliches.length, 8);
    var score = chars === 0 ? 0 : Math.max(0, Math.min(100, Math.round(raw)));
    if (chars > 0 && words < 4) score = Math.min(score, 12);

    var band = bandOf(score);
    var fits = {
      tinder: chars <= LIMITS.tinder,
      bumble: chars <= LIMITS.bumble,
      hinge: chars <= LIMITS.hinge
    };

    var advice = [];
    if (chars === 0) {
      advice.push(lang === "ko" ? "프로필 소개를 붙여넣으면 줄마다 답장할 거리가 있는지 봅니다." : "Paste your bio and the desk checks every line for something a stranger can reply to.");
    } else {
      if (cliches.length > 0) {
        advice.push(lang === "ko"
          ? "상투어 " + cliches.length + "개를 먼저 바꾸세요. “" + cliches[0].term + "” 대신: " + cliches[0].swap
          : "Swap the " + cliches.length + (cliches.length === 1 ? " cliché" : " clichés") + " first. Instead of “" + cliches[0].term + "”: " + cliches[0].swap);
      }
      if (handleLines < 2 && chars > 0) {
        advice.push(lang === "ko"
          ? "답장할 거리가 있는 줄이 " + handleLines + "개뿐입니다. 장소 하나, 의견 하나를 더 넣으세요."
          : (handleLines === 0
            ? "No line has a handle yet. Add one named place and one opinion."
            : "Only " + handleLines + " line has a handle. Add one named place and one opinion."));
      }
      if (marks.question === 0 && marks.choice === 0 && chars > 0) {
        advice.push(lang === "ko"
          ? "질문이나 ‘A 아니면 B’ 선택지를 하나 주면 첫마디를 쓰기 쉬워집니다."
          : "Give them an either/or or a question — it is the easiest first line to write.");
      }
      if (!fits.tinder) {
        advice.push(lang === "ko"
          ? "Tinder 소개 상한(500자)을 " + (chars - LIMITS.tinder) + "자 넘습니다. 앱은 조용히 잘라 냅니다."
          : "Over Tinder's 500-character limit by " + (chars - LIMITS.tinder) + ". The app cuts the end off without telling you.");
      }
      if (marks.proper === 0 && marks.time === 0 && chars > 0) {
        advice.push(lang === "ko" ? "고유한 이름이나 숫자가 하나도 없습니다. 가게 이름, 요일, 거리 중 하나를 넣으세요." : "Not one name or number in the whole bio. Add a shop, a day or a street.");
      }
    }

    return {
      chars: chars,
      words: words,
      lineCount: lines.length,
      handleLines: handleLines,
      totalSignals: totalSignals,
      clicheCount: cliches.length,
      clicheLines: clicheLines,
      marks: marks,
      lines: lineObjs,
      cliches: cliches,
      score: score,
      band: band.key,
      bandLabel: lang === "ko" ? band.ko : band.en,
      fits: fits,
      advice: advice
    };
  }

  /* ---------- the bio builder: six answers in, three drafts out ---------- */

  var PROMPTS = [
    { id: "place", en: "A place you would take someone by week two", ko: "2주 안에 데려가고 싶은 곳", phEn: "the night market on 5th", phKo: "성수동 야시장" },
    { id: "hill", en: "A small opinion you will defend", ko: "작게라도 끝까지 주장하는 의견", phEn: "the best dumplings in the city are at that night market", phKo: "성수동 만두가 이 도시 최고다" },
    { id: "laugh", en: "The last thing that made you laugh", ko: "최근에 제일 웃겼던 일", phEn: "my neighbour's cat missing the sofa by a metre", phKo: "옆집 고양이가 소파에서 한 뼘 빗나간 것" },
    { id: "sunday", en: "What a normal Sunday looks like", ko: "평범한 일요일의 모습", phEn: "a river loop, then coffee at Rival", phKo: "한강 자전거 한 바퀴, 그다음 단골 카페" },
    { id: "person", en: "Finish the line: “We'll get along if…”", ko: "이 문장을 완성해 보세요: “나와 잘 맞는 사람은…”", phEn: "you have opinions about movies — or a favourite terrible one", phKo: "영화 얘기를 좋아하는 사람" },
    { id: "teach", en: "Something you could teach in ten minutes", ko: "10분이면 가르쳐 줄 수 있는 것", phEn: "how to fold a dumpling that stays shut", phKo: "만두를 예쁘게 접는 법" }
  ];

  function cleanAnswer(v) {
    var t = stripEnd(v);
    return t.replace(/\s+/g, " ");
  }

  function joinList(parts, lang) {
    // Join clauses with a natural connector without duplicating final stops.
    var sep = lang === "ko" ? " " : " ";
    return parts.filter(function (p) { return p; }).join(sep);
  }

  function promptLabels(lang) {
    return lang === "ko" ? {
      hill: "내가 끝까지 주장하는 것",
      sunday: "평범한 일요일",
      person: "나와 잘 맞는 사람",
      teach: "10분이면 가르쳐 줄 수 있는 것",
      place: "물어봐 주세요"
    } : {
      hill: "A hill I'll die on",
      sunday: "My ideal Sunday",
      person: "We'll get along if",
      teach: "The one thing I'd teach you",
      place: "Ask me about"
    };
  }

  function buildBio(answers, lang) {
    lang = lang === "ko" ? "ko" : "en";
    answers = answers || {};
    var a = {};
    var missing = [];
    for (var i = 0; i < PROMPTS.length; i++) {
      var id = PROMPTS[i].id;
      a[id] = cleanAnswer(answers[id]);
      if (!a[id]) missing.push(id);
    }

    var drafts = [];
    var promptsOut = [];
    var labels = promptLabels(lang);

    if (a.place || a.hill) {
      var shortParts = [];
      if (a.place && a.hill) {
        shortParts = lang === "ko"
          ? [a.place + " 얘기부터 해요. " + a.hill + " — 이건 꽤 진심이에요."]
          : ["Ask me about " + a.place + ". I'll argue that " + a.hill + "."];
      } else if (a.place) {
        shortParts = lang === "ko"
          ? [a.place + " 얘기부터 해요. 거기서 뭘 먹는지부터 물어봐 주세요."]
          : ["Ask me about " + a.place + ". Start with what I order there."];
      } else {
        shortParts = lang === "ko"
          ? [a.hill + " — 이건 꽤 진심이에요. 왜인지 물어봐 주세요."]
          : ["I'll argue that " + a.hill + " — ask me why."];
      }
      var shortText = shortParts.join(" ");
      drafts.push(makeDraft("short", lang === "ko" ? "짧게 (150자 안)" : "Short (within 150)", shortText, lang));
    }

    if (a.place || a.hill || a.sunday || a.person) {
      var sLines = [];
      if (a.place) sLines.push(lang === "ko" ? a.place + " 얘기부터 해요." : "Ask me about " + a.place + ".");
      if (a.hill) sLines.push(lang === "ko" ? a.hill + " — 끝까지 주장합니다." : "Small hill I'll die on: " + a.hill + ".");
      if (a.sunday) sLines.push(lang === "ko" ? "평범한 일요일은 " + a.sunday + "." : "Normal Sunday: " + a.sunday + ".");
      if (a.person) sLines.push(lang === "ko" ? "나와 잘 맞는 사람은 " + a.person + "." : "We'll get along if " + a.person + ".");
      var standardText = sLines.join("\n");
      // If the four lines run over Bumble's 300, drop lines from the end
      // until it fits, recording what was left out.
      var dropped = [];
      var order = [a.place ? "place" : null, a.hill ? "hill" : null, a.sunday ? "sunday" : null, a.person ? "person" : null].filter(Boolean);
      while (charCount(standardText) > LIMITS.bumble && order.length > 2) {
        var cut = order.pop();
        dropped.push(cut);
        sLines = [];
        if (a.place && order.indexOf("place") !== -1) sLines.push(lang === "ko" ? a.place + " 얘기부터 해요." : "Ask me about " + a.place + ".");
        if (a.hill && order.indexOf("hill") !== -1) sLines.push(lang === "ko" ? a.hill + " — 끝까지 주장합니다." : "Small hill I'll die on: " + a.hill + ".");
        if (a.sunday && order.indexOf("sunday") !== -1) sLines.push(lang === "ko" ? "평범한 일요일은 " + a.sunday + "." : "Normal Sunday: " + a.sunday + ".");
        if (a.person && order.indexOf("person") !== -1) sLines.push(lang === "ko" ? "나와 잘 맞는 사람은 " + a.person + "." : "We'll get along if " + a.person + ".");
        standardText = sLines.join("\n");
      }
      var dStd = makeDraft("standard", lang === "ko" ? "표준 (300자 안)" : "Standard (within 300)", standardText, lang);
      dStd.dropped = dropped;
      drafts.push(dStd);
    }

    var pairs = [
      ["hill", a.hill], ["place", a.place], ["sunday", a.sunday], ["person", a.person], ["teach", a.teach]
    ];
    for (var p = 0; p < pairs.length; p++) {
      var key = pairs[p][0], val = pairs[p][1];
      if (!val) continue;
      promptsOut.push({
        key: key,
        question: labels[key],
        answer: val,
        chars: charCount(val),
        fitsHinge: charCount(val) <= LIMITS.hinge,
        over: Math.max(0, charCount(val) - LIMITS.hinge),
        audit: auditBio(val, lang)
      });
    }

    var clicheWarn = [];
    for (var m = 0; m < PROMPTS.length; m++) {
      var pid = PROMPTS[m].id;
      if (!a[pid]) continue;
      var hits = clicheScan(a[pid], lang);
      if (hits.length) clicheWarn.push({ field: pid, swaps: hits });
    }

    return {
      drafts: drafts,
      prompts: promptsOut,
      missing: missing,
      clicheWarn: clicheWarn,
      empty: drafts.length === 0
    };
  }

  function makeDraft(id, label, text, lang) {
    var audit = auditBio(text, lang);
    return {
      id: id,
      label: label,
      text: text,
      chars: audit.chars,
      fits: audit.fits,
      score: audit.score,
      band: audit.band,
      handleLines: audit.handleLines,
      clicheCount: audit.clicheCount
    };
  }

  /* ---------- photo order: six slots, what each one has to prove ---------- */

  var PHOTO_CHECKS = [
    { id: "a", slot: 1, en: "Photo 1: your face is clear — eyes visible, no sunglasses, face takes up a real part of the frame.", ko: "1번 사진: 얼굴이 또렷합니다 — 눈이 보이고, 선글라스 없고, 화면에서 얼굴이 충분히 큽니다." },
    { id: "b", slot: 1, en: "Photo 1 was taken in the last 12 months.", ko: "1번 사진은 최근 12개월 안에 찍었습니다." },
    { id: "c", slot: 2, en: "Photo 2 shows you from about the knees up, not just a head crop.", ko: "2번 사진은 무릎 위 정도까지 나옵니다. 얼굴만 잘라 놓은 사진이 아닙니다." },
    { id: "d", slot: 3, en: "Photo 3 shows something you actually do — you are in the middle of it.", ko: "3번 사진은 실제로 하는 일을 보여 줍니다 — 하고 있는 중간 모습입니다." },
    { id: "e", slot: 4, en: "Photo 4 has one other person, and you are easy to pick out.", ko: "4번 사진에는 다른 사람이 한 명 있고, 내가 누구인지 바로 보입니다." },
    { id: "g", slot: 5, en: "Photo 5 has a thing a stranger could ask about — a dog, a place, an object, an outfit.", ko: "5번 사진에는 상대가 물어볼 만한 것이 있습니다 — 강아지, 장소, 물건, 옷." },
    { id: "h", slot: 6, en: "Photo 6 is from a different day or place than the other five.", ko: "6번 사진은 나머지 다섯 장과 다른 날, 다른 장소에서 찍었습니다." },
    { id: "f", slot: 0, en: "None of the six is a crowd shot, a cut-out ex, or a child who is not yours.", ko: "여섯 장 중에 단체 사진, 잘라 낸 전 연인, 내 아이가 아닌 아이는 없습니다." },
    { id: "i", slot: 0, en: "At least three of the six were taken this year.", ko: "여섯 장 중 최소 세 장은 올해 찍었습니다." },
    { id: "j", slot: 0, en: "No car, landscape, screenshot or gym-mirror photo in the set.", ko: "차, 풍경, 캡처, 헬스장 거울 사진은 없습니다." },
    { id: "k", slot: 0, en: "The same outfit does not appear in more than two photos.", ko: "같은 옷이 세 장 이상 나오지 않습니다." },
    { id: "l", slot: 0, en: "In at least one photo you are smiling or doing something with your face other than a straight stare.", ko: "적어도 한 장에서는 웃거나, 무표정으로 정면을 응시하지 않습니다." }
  ];

  var PHOTO_SLOTS = [
    { no: 1, key: "face", en: "You, this year, recognisable in one second", ko: "올해의 나, 1초 만에 알아볼 수 있게" },
    { no: 2, key: "body", en: "What you look like from the shoulders down", ko: "어깨 아래로 어떻게 생겼는지" },
    { no: 3, key: "doing", en: "Something you actually do", ko: "실제로 하는 일" },
    { no: 4, key: "people", en: "You have people", ko: "내 사람들이 있다는 것" },
    { no: 5, key: "detail", en: "A thing to comment on", ko: "한마디 걸 수 있는 것" },
    { no: 6, key: "sixth", en: "You, without trying", ko: "애쓰지 않은 나" }
  ];

  function photoChecks(lang) {
    return PHOTO_CHECKS.map(function (c) {
      return { id: c.id, slot: c.slot, text: lang === "ko" ? c.ko : c.en };
    });
  }

  function photoPlan(checks, lang) {
    lang = lang === "ko" ? "ko" : "en";
    checks = checks || {};
    var done = 0;
    var checked = {};
    for (var i = 0; i < PHOTO_CHECKS.length; i++) {
      var id = PHOTO_CHECKS[i].id;
      checked[id] = !!checks[id];
      if (checked[id]) done += 1;
    }
    var slots = [];
    for (var s = 0; s < PHOTO_SLOTS.length; s++) {
      var sl = PHOTO_SLOTS[s];
      var items = [];
      for (var c2 = 0; c2 < PHOTO_CHECKS.length; c2++) {
        if (PHOTO_CHECKS[c2].slot === sl.no) {
          items.push({ id: PHOTO_CHECKS[c2].id, text: lang === "ko" ? PHOTO_CHECKS[c2].ko : PHOTO_CHECKS[c2].en, done: checked[PHOTO_CHECKS[c2].id] });
        }
      }
      var allDone = items.length > 0 && items.every(function (x) { return x.done; });
      slots.push({
        no: sl.no,
        title: lang === "ko" ? sl.ko : sl.en,
        items: items,
        complete: allDone
      });
    }
    var gaps = [];
    for (var g = 0; g < PHOTO_CHECKS.length; g++) {
      if (!checked[PHOTO_CHECKS[g].id]) {
        gaps.push({ id: PHOTO_CHECKS[g].id, slot: PHOTO_CHECKS[g].slot, text: lang === "ko" ? PHOTO_CHECKS[g].ko : PHOTO_CHECKS[g].en });
      }
    }
    var total = PHOTO_CHECKS.length;
    var pct = Math.round(done / total * 100);
    var tier = done >= 12 ? "ready" : done >= 9 ? "almost" : done >= 5 ? "half" : "reset";
    var tierLabels = lang === "ko"
      ? { ready: "사진 여섯 장 준비 완료", almost: "거의 됐습니다", half: "반쯤 됐습니다", reset: "다시 고르는 편이 빠릅니다" }
      : { ready: "Photo set ready", almost: "Almost there", half: "Halfway", reset: "Easier to pick again" };
    return { done: done, total: total, pct: pct, tier: tier, tierLabel: tierLabels[tier], slots: slots, gaps: gaps, checks: checked };
  }

  /* ---------- the first message: one detail, one question, under 25 words ---------- */

  var OPENER_TEMPLATES = {
    en: {
      playful: [
        "“{d}” — okay, I'll bite. What's the story there?",
        "Three options for “{d}” — you rank them, or I guess. Go.",
        "“{d}” is a lot to scroll past. What's the story?"
      ],
      plain: [
        "Hey — “{d}” caught my eye. How did that start?",
        "Genuine question: what's the backstory on “{d}”?",
        "I'm curious about “{d}” — what's the version you'd tell a friend?"
      ],
      curious: [
        "Okay, “{d}” — what's the part that isn't in the caption?",
        "I keep coming back to “{d}”. What should I know before I ask?",
        "“{d}” sounds like it has a story. What happened the day it did?"
      ]
    },
    ko: {
      playful: [
        "“{d}” — 이건 그냥 지나칠 수가 없네요. 무슨 일이었어요?",
        "“{d}” 세 가지만 꼽아 주세요. 제가 맞혀 볼게요.",
        "프로필에 “{d}” — 그냥 지나치라는 건 너무한데요. 얘기 좀 해 주세요?"
      ],
      plain: [
        "안녕하세요 — “{d}” 얘기가 눈에 들어와서요. 어떻게 시작된 건가요?",
        "진짜 궁금해서요: “{d}” 뒤에는 어떤 얘기가 있어요?",
        "“{d}” 얘기, 자꾸 눈에 밟히네요. 친구한테 하듯 한 번 들려주실래요?"
      ],
      curious: [
        "“{d}” — 사진에 안 나온 부분은 뭔가요?",
        "“{d}” 얘기, 자꾸 눈에 밟히네요. 물어보기 전에 뭘 알아야 할까요?",
        "“{d}” — 사연이 있어 보여요. 그날 무슨 일이 있었어요?"
      ]
    }
  };

  var TONES = ["playful", "plain", "curious"];

  function cleanDetail(detail) {
    var d = str(detail).replace(/\s+/g, " ").trim();
    d = d.replace(/^["'“”‘’]+|["'“”‘’.!?]+$/g, "").trim();
    return d;
  }

  function checkOpener(text, lang) {
    lang = lang === "ko" ? "ko" : "en";
    var t = norm(text);
    var words = wordCount(t);
    var hasQuestion = /[?？]/.test(t);
    var hasChoice = /\b(?:or|versus|vs\.?)\b/i.test(t) || /(?:아니면|또는|말고|중에|세 가지|세 개)/.test(t);
    var greetingOnly = /^(?:hey+|hi+|hello+|yo+|sup|hi there|how are you|how's it going|what'?s up|wyd|안녕(?:하세요)?|반가워요|하이)[\s!.~?？]*$/i.test(t);
    var looksOnly = /^(?:you'?re|ur|u r|you are)\s+(?:so\s+|really\s+)?(?:hot|sexy|beautiful|gorgeous|cute|pretty|lovely)[\s!.~]*$/i.test(t) ||
      /^(?:이쁘다|예쁘다|섹시하다|몸매\s*좋다|예뻐요|이뻐요)[\s!.~]*$/.test(t);
    var pass = true;
    var issues = [];
    if (!t) { pass = false; issues.push("empty"); }
    if (greetingOnly) { pass = false; issues.push("greeting"); }
    if (looksOnly) { pass = false; issues.push("looks"); }
    if (words > 25) { pass = false; issues.push("long"); }
    if (t && !hasQuestion && !hasChoice && !greetingOnly && !looksOnly) { pass = false; issues.push("no_ask"); }
    return {
      text: str(text).trim(),
      words: words,
      chars: charCount(t),
      hasQuestion: hasQuestion,
      hasChoice: hasChoice,
      greetingOnly: greetingOnly,
      looksOnly: looksOnly,
      long: words > 25,
      pass: pass,
      issues: issues
    };
  }

  function openers(detail, tone, lang) {
    lang = lang === "ko" ? "ko" : "en";
    var d = cleanDetail(detail);
    if (!d) return [];
    tone = OPENER_TEMPLATES[lang][tone] ? tone : "plain";
    var list = OPENER_TEMPLATES[lang][tone];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var text = list[i].replace(/\{d\}/g, d);
      out.push({ text: text, check: checkOpener(text, lang), tone: tone });
    }
    return out;
  }

  function planInvite(place, day, lang) {
    lang = lang === "ko" ? "ko" : "en";
    var p = stripEnd(place);
    var d = stripEnd(day);
    if (!p && !d) return [];
    var out = [];
    if (lang === "ko") {
      if (p && d) {
        out.push(d + "에 " + p + " 갈 생각인데, 같이 갈래요?");
        out.push(d + ", " + p + " — 어때요?");
      } else if (p) {
        out.push("이번 주에 " + p + " 갈 건데, 같이 갈래요?");
        out.push(p + " 한번 가 보실래요? 제가 고르면 되게 잘 고릅니다.");
      } else {
        out.push(d + "에 시간 돼요? 제가 아는 데로 데려갈게요.");
      }
    } else {
      if (p && d) {
        out.push("I'm going to " + p + " on " + d + " anyway. Come with me?");
        out.push(d + ", " + p + " — in?");
      } else if (p) {
        out.push("I'm going to " + p + " this week anyway. Come with me?");
        out.push("I know a " + p + " worth leaving the house for. Free this week?");
      } else {
        out.push("Are you free " + d + "? I know a place worth the trip.");
      }
    }
    return out;
  }

  /* ---------- examples the desk starts with ---------- */

  function exampleBios(lang) {
    if (lang === "ko") {
      return [
        { id: "wallpaper", label: "배경지", text: "여행 좋아해요. 잘 웃고 긍정적인 사람이 좋아요. 맛집 탐방 다녀요. 솔직하고 성격 좋은 분 찾아요. 커피랑 강아지 좋아합니다." },
        { id: "partly", label: "반쯤", text: "여행 좋아해요. 일요일엔 한강에서 자전거를 타요. 솔직하고 배려심 있는 분이면 좋겠어요." },
        { id: "built", label: "고친 예시", text: "성수동 야시장 얘기부터 해요 — 거기 만두가 이 도시 최고라고 주장할 자신 있어요.\n평범한 일요일은 한강 자전거 한 바퀴, 그다음 단골 카페.\n영화 얘기를 좋아하는 사람이면 잘 맞아요. 아니면 최악의 영화 하나쯤은 있어야죠.\n만두를 예쁘게 접는 법은 10분이면 가르쳐 줄 수 있어요." }
      ];
    }
    return [
      { id: "wallpaper", label: "Wallpaper", text: "I love to laugh and travel. Looking for my partner in crime. Work hard, play hard. Good vibes only — no drama. Love my dog and a glass of wine." },
      { id: "partly", label: "Partly there", text: "I love to laugh and travel. On Sundays I run the river loop and get coffee. I'm looking for someone honest and easy going." },
      { id: "built", label: "Built", text: "Ask me about the night market on 5th — I will argue it has the best dumplings in the city.\nNormal Sunday: the river loop, then coffee at Rival.\nWe'll get along if you have opinions about movies. Or a favourite terrible one.\nI could teach you to fold a dumpling in 10 minutes." }
    ];
  }

  function exampleAnswers(lang) {
    if (lang === "ko") {
      return {
        place: "성수동 야시장",
        hill: "성수동 만두가 이 도시 최고다",
        laugh: "옆집 고양이가 소파에서 한 뼘 빗나간 것",
        sunday: "한강 자전거 한 바퀴, 그다음 단골 카페",
        person: "영화 얘기를 좋아하는 사람",
        teach: "만두를 예쁘게 접는 법"
      };
    }
    return {
      place: "the night market on 5th",
      hill: "the best dumplings in the city are at that night market",
      laugh: "my neighbour's cat missing the sofa by a metre",
      sunday: "a river loop, then coffee at Rival",
      person: "you have opinions about movies — or a favourite terrible one",
      teach: "how to fold a dumpling that stays shut"
    };
  }

  return {
    LIMITS: LIMITS,
    CLICHES: CLICHES,
    BANDS: BANDS,
    PROMPTS: PROMPTS,
    PHOTO_CHECKS: PHOTO_CHECKS,
    PHOTO_SLOTS: PHOTO_SLOTS,
    TONES: TONES,
    SIGNAL_ORDER: SIGNAL_ORDER,
    norm: norm,
    charCount: charCount,
    wordCount: wordCount,
    stripEnd: stripEnd,
    escapeHtml: escapeHtml,
    clicheScan: clicheScan,
    lineSignals: lineSignals,
    hasProper: hasProper,
    splitLines: splitLines,
    bandOf: bandOf,
    auditBio: auditBio,
    buildBio: buildBio,
    photoChecks: photoChecks,
    photoPlan: photoPlan,
    cleanDetail: cleanDetail,
    openers: openers,
    checkOpener: checkOpener,
    planInvite: planInvite,
    exampleBios: exampleBios,
    exampleAnswers: exampleAnswers,
    promptLabels: promptLabels
  };
});
