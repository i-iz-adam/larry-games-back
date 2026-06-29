const { Colors } = require("discord.js");
const { urls, testMode } = require(`data/config`);

const LarryEmoji = {
  game_20q: `<:20_questions:1501061439417221160>`,
  a: `<:a_:1264777276533510217>`, // , //:"🇦",
  game_aa: `<:AA_acronyms_anonymous:1501062217494298644>`,
  acid: `<:larry_acid:1285837198389936142>`, // :"☠",`
  game_adventurers: `<:Adventurers:1501060421841322034>`,
  airstrike: `<:bomb:1264776728069541888>`,
  alarm: `<a:alarm_clock:1504263499701026966>`, // :"🚨",
  game_attack: `<:Dice_attack:1501060596572098640>`,
  b: `<:b_:1264777304744132688>`, // , //:"🇧",
  bang: `<:rockfall2:1459697323759112388>`,
  bat: `<:bat2:1459697313235865612>`, // :"🦇",
  black: `<a:black:1498843761936040118>`, // :"⚫",
  black_team: !testMode ? `<:larry_black:1470933341543862303>` : `⚫`,
  blue: `<a:blue:1498843774892249208>`, // :"🔵",
  blue_team: !testMode ? `<:larry_blue:1470933349114576967>` : `🔵`,
  boat: `<:boat:1264775613806284851>`,
  bomb: `<:explode:1264775712905367654>`,
  bone: `<:bone2:1459697309037105162>`, // :"🦴",
  game_boats: `<:Battle_boats:1501060175249805483>`,
  boot: !testMode ? `<:boot:1450310219140825229>` : `🥾`,
  c: `<:c_:1264777515616964650>`, // , //:"🇨",
  card_fan: !testMode ? "<a:cards:1501431596547313735>" : "🃏",
  card_sD: `<:card_sD:1458258918068453587>`,
  card_sH: `<:card_sH:1458258920392101930>`,
  card_sC: `<:card_sC:1458258923084714068>`,
  card_sS: `<:card_sS:1458258925819531401>`,
  card_r1: `<:card_r1:1458258862896451689>`,
  card_r14: `<:card_r1:1458258862896451689>`,
  card_r2: `<:card_r2:1458258864981147773>`,
  card_r3: `<:card_r3:1458258900859224116>`,
  card_r4: `<:card_r4:1458258916352720960>`,
  card_r5: `<:card_r5:1458258871658483795>`,
  card_r6: `<:card_r6:1458258906114686986>`,
  card_r7: `<:card_r7:1458258880428769371>`,
  card_r8: `<:card_r8:1458258866847612968>`,
  card_r9: `<:card_r9:1458258878553657472>`,
  card_r10: `<:card_r10:1458258890285252669>`,
  card_r11: `<:card_r11:1458258887978389558>`,
  card_r12: `<:card_r12:1458258892231540787>`,
  card_r13: `<:card_r13:1458258898392842342>`,
  card_b1: `<:card_b1:1458258869355679784>`,
  card_b14: `<:card_b1:1458258869355679784>`,
  card_b2: `<:card_b2:1458258908459307080>`,
  card_b3: `<:card_b3:1458258886065655870>`,
  card_b4: `<:card_b4:1458258859453055043>`,
  card_b5: `<:card_b5:1458258884060905495>`,
  card_b6: `<:card_b6:1458258874455822423>`,
  card_b7: `<:card_b7:1458258876557431000>`,
  card_b8: `<:card_b8:1458258896006283316>`,
  card_b9: `<:card_b9:1458258912355811573>`,
  card_b10: `<:card_b10:1458258914486522082>`,
  card_b11: `<:card_b11:1458258903295987876>`,
  card_b12: `<:card_b12:1458258894059995348>`,
  card_b13: `<:card_b13:1458258882190119044>`,
  check: `<a:green_check:1300081501458661436>`, // :"✅",
  chicken: `<:chicken:1264785443640049735>`, // :"🐔",
  game_codebreaker: `<:Code_breaker:1501061607688634388>`,
  coffin: `<a:coffin:1478616724831076466>`,
  coins: `<:larry_coins:1473583169566674995>`, // :"💰",
  common: !testMode
    ? `<:larrycommon2:1484108786011471965>`
    : `<:larrycommon:1484024982647341066>`,
  clownfish: `<a:clownfish:1503985804295540776>`,
  cross: `<a:cross:1468112931907567758>`, // server emote
  d: `<:d_:1264777331067715656>`, // , //:"🇩",
  d1: `<:d1:1501842905608884316>`,
  d2: `<:d2:1501842909677486120>`,
  d3: `<:d3:1501842913649365124>`,
  d4: `<:d4:1501842917906579526>`,
  d5: `<:d5:1501842923124162610>`,
  d6: `<:d6:1501842926802698290>`,
  d10: `<:d10:1501842931588530226>`,
  d10a: `<:d10alt:1501842933857521824>`,
  d10i: `<:d10i:1501842935610609856>`,
  d10ia: `<:d10i_alt:1501842937728729201>`,
  dice_1: `<:d1:1407924641397215273>`,
  dice_2: `<:d2:1407924661009776740>`,
  dice_3: `<:d3:1407924683017551954>`,
  dice_4: `<:d4:1407924704790053087>`,
  dice_5: `<:d5:1407924722171117649>`,
  dice_6: `<:d6:1407924743671119893>`,
  game_dice: `<:Dice_dare:1501062795523788810>`,
  dice_roll: `<a:dice_roll:1414166150400446464>`,
  down: !testMode ? `<a:arrows_down:1440874548634583071>` : `🔽`,
  e: `<:e_:1264777357437173821>`, // : "🇪",
  eel: `<a:eel:1503985811371065384>`,
  epic: !testMode
    ? `<:larryepic2:1484108781771165830>`
    : `<:larryepic:1484024975877734562>`,
  f: `<:f_:1264775589450092544>`, // , //:"🇫"
  farm_weeds: !testMode
    ? `<:farm_weeds:1473965130747482222>`
    : `<:farm_weeds:1473833195052208219>`,
  farm_tomacco: !testMode
    ? `<:farm_tomacco:1473965126733402224>`
    : `<:farm_tomacco:1473833198797459456>`,
  farm_gmopotato: !testMode
    ? `<:farm_gmopotato:1473965121381597379>`
    : `<:farm_gmopotato:1473833203864178781>`,
  farm_silvertongue: !testMode
    ? `<:farm_silvertongue:1473965125085171822>`
    : `<:farm_silvertongue:1473833200294822123>`,
  farm_perfection: `<:farm_perfection:1497076974072365167>`,
  farm_triffids: !testMode
    ? `<:farm_triffids:1473965128792674406>`
    : `<:farm_triffids:1473833197115543562>`,
  farm_moonshine: !testMode
    ? `<:farm_moonshine:1473965123285553298>`
    : `<:farm_moonshine:1473833201980932259>`,
  farm_corn: !testMode
    ? `<:farm_corn:1473965118932123720>`
    : `<:farm_corn:1473833207014096976>`,
  fertiliser: !testMode
    ? `<:fertiliser:1475327196636774500>`
    : `<:fertiliser:1475327381706117270>`,
  fish: `<a:fish:1503968239439314994>`,
  flashing_coin: !testMode ? "<a:flashing_coin:1501008277108953088>" : "🪙",
  flashlight: `<:torch:1264776471654695033>`, // :"🔦",
  g: `<:g_:1264777387711922267>`, // : "🇬",
  game_doodleguess: `<:doodleguess:1509080872005927006>`,
  game_trivia: `<:trivia:1509080636739293284>`,
  game_spades: `<:spades:1509080754989301931>`,
  gem: `<:gems2:1459697321590784191>`, // :"💎",
  gold: `<:gold2:1459697304717103277>`, // :"👑",
  green: `<a:green:1498843782677008487>`, // :"🟢",
  green_team: !testMode ? `<:larry_green:1470933353224998964>` : `🟢`,
  h: `<:h_:1264777413196251230>`, // : "🇭",
  game_hangman: `<:Hangman:1501061691973042197>`,
  heads: `<:larry_heads:1446397061829361725>`, // :"🐵",
  hook: `<a:hook:1503968245680439296>`,
  game_higherlower: `<:Higher_lower:1501060701110931547>`,
  game_hilodice: `<:Hi_lo_dice:1501062883260371095>`,
  horizontal: `↔`,
  i: `<:i_:1264775513428201562>`, // , //:"🇮",
  idol: `<:idol2:1459697317509857360>`, // :"🗿",
  innocent: `<:innocent:1264785469548527679>`, // :"😇",
  j: `<:j_:1264777448827130017>`, // , //:"🇯",
  larry: `<:larry:1347777909661765715>`, // In server
  larry_arrow: `<a:larry_arrow:1354359860153548800>`,
  larry_arrow_down: `<a:larry_arrow_down:1446003137398702130>`,
  larry_arrow_up: `<a:larry_arrow_up:1446003085867487437>`,
  larry_arrow_reverse: `<a:larry_arrow_reverse:1446003157485224016>`,
  larry_copper: `<:larry_copper:1465872470509748224>`,
  larry_gold: `<:larry_gold:1465872660910309479>`,
  larry_silver: `<:larry_silver:1465872578299166902>`,
  legendary: !testMode
    ? `<:larrylegendary:1484024540513173604>`
    : `<:larrylegendary:1484024974510522508>`,
  line: `<a:line:1473518154939498528>`,
  line_up: `<a:line_up:1473517212294709409>`,
  line_down: `<a:line_down:1473517256720908359>`,
  line_reverse: `<a:line_reverse:1473517237078986915>`,
  lizard: !testMode ? `<:lizard:1264775689119207444>` : `🦎`, // :"🦎",
  loading: `<a:Larry_Thinking:1489882955110289559>`, // :"⏳",
  game_laststand: `<:Larrys_last_stand:1501060280967495822>`,
  game_mathrace: `<:Math_race:1501062991817347123>`,
  game_memory: `<:Memory:1501062151694192660>`,
  num0: `<:0_:1264776905895182407>`, // : "0️⃣",
  num1: `<:1_:1264776943186874440>`, // : "1️⃣",
  num2: `<:2_:1264776967211847832>`, // : "2️⃣",
  num3: `<:3_:1264776996358062263>`, // : "3️⃣",
  num4: `<:4_:1264777020689092619>`, // : "4️⃣",
  num5: `<:5_:1264777044055560192>`, // , //:"5️⃣",
  num6: `<:6_:1264777073180934214>`, // : "6️⃣",
  num7: `<:7_:1264777100980654211>`, // , //:"7️⃣",
  num8: `<:8_:1264777128298156034>`, // , //:"8️⃣",
  num9: `<:9_:1264777155468984332>`, // , //:"9️⃣",
  num10: `<:10:1264777183126360065>`, // , //:"🔟",
  paper: !testMode ? `<:paper:1264776423764262912>` : `📄`, // :"🧻",
  purple_team: !testMode ? `<:larry_purple:1470933346556055562>` : `🟣`,
  rare: !testMode
    ? `<:larryrare2:1484108783977365525>`
    : `<:larryrare:1484024978629197905>`,
  red_team: !testMode ? `<:larry_red:1470933343775232052>` : `🔴`,
  reload: `<:reload:1264776007412482149>`, // :"🔄",
  red: `<a:red:1498843771037683813>`, // :"🔴",
  retreat: `<a:retreat:1264775164327886888>`, // :"🏳",
  rock: !testMode ? `<:rock:1264776448842006609>` : `🪨`, // :"🌑",
  roulette: !testMode ? "<a:roulette_sml:1501431629435109408>" : "🎡",
  runner: !testMode ? "<a:runner:1501008357245452296>" : "🏃",
  game_rlgl: `<:Red_light_green_light:1501061217895186522>`,
  game_rpsls: `<:Rock_paper_scissors:1501060984805261484>`,
  game_says: `<:Larry_says:1501063244406718665>`,
  game_sequence: `<:Sequence:1501063071177638009>`,
  game_shootout: `<:Shootout:1501061534842097744>`,
  shield: `<a:shield:1478614264036982936>`,
  swords: `<a:swords:1478615879842398278>`,
  game_sos: `<:Split_or_steal:1501062458289295482>`,
  slots: !testMode ? "<a:slots:1501008290082197564>" : "🎰",
  space: !testMode ? `<:space:1401049196559208479>` : ` `,
  satellite: `<:satellite:1264776137326985217>`,
  shoot: `<:shoot:1264775968904577066>`, // :"🔫",
  snake: `<:snake2:1459697319502020659>`, // :"🐍",
  spock: !testMode ? `<:spock:1264775790659371051>` : `🖖`, // :"🖖",
  spider: `<:spider2:1459697310706438332>`, // :"🕷",
  scissors: !testMode ? `<:scissors:1264781993556578345>` : `✂`, // :"✂",
  skull: `<:skullarry:1407939647601901609>`, // :"💀",
  shark: `<a:shark:1503995467590275143>`,
  sheriff: `<:sheriff:1264785460849410048>`, // :"👮‍♂️",
  slots_1: !testMode
    ? `<a:slots_1:1478925827377860778>`
    : `<a:slots_1:1478932032284528690>`,
  slots_2: !testMode
    ? `<a:slots_3:1478930085443797122>`
    : `<a:slots_3:1478932025263001660>`,
  slots_3: !testMode
    ? `<a:slots_6:1478934524321857757>`
    : `<a:slots_6:1478933989556490373>`,
  slots_4: !testMode
    ? `<a:slots_7:1478934519523577906>`
    : `<a:slots_7:1478934002814681269>`,
  slots_5: !testMode
    ? `<a:slots_8:1478936759373926521>`
    : `<a:slots_8:1478936945378988155>`,
  slots_6: !testMode
    ? `<a:slots_9:1478937847976296480>`
    : `<a:slots_9:1478937760197906594>`,
  slots_7: !testMode
    ? `<a:slots_10:1478938085013192836>`
    : `<a:slots_10:1478938177904312464>`,
  stop: `<a:flashing_stop:1502478189245759608>`,
  tent: `<:tent2:1459697306692751491>`, // :"🏕",
  target: `<:aim:1264776048881434705>`,
  tails: `<:larry_tails:1446397083161595935>`, // :"🐒",
  tag: `<:tag:1478989934189744129>`,
  game_twoup: `<:Two_up:1501062716520005632>`,
  tyre: `<:tyre2:1459697080699322561>`,
  uncommon: !testMode
    ? `<:larryuncommon:1484024547316469760>`
    : `<:larryuncommon:1484024980802109632>`,
  up: !testMode ? `<a:arrows_up:1440874536298877109>` : `🔼`,
  vertical: `↕`,
  game_whodunnit: `<:Whodunnit:1501060887254007868> `,
  game_wordchain: `<:Word_chain:1501063162450153472>`,
  game_ww: `<:The_curse_of_the_werewolf:1501061861951410206> `,
  worms: !testMode
    ? `<:worms:1475297150983213161>`
    : `<:worms:1475297188807573646>`,
  wave: `<:wave:1264776702546935869>`,
  warn: `<a:warning:1468112847090487336>`, // :"⚠",
  whale: `<a:whale:1503985822284906657>`,
  yellow_team: !testMode ? `<:larry_yellow:1470933351220121813>` : `🟡`,
};

module.exports = {
  LarryColours: {
    ...Colors,
    liteGrey: 0xcac5c1,
    game: 0xd01c0e, // red
    default: 0x4fa2df, // blue
    admin: 0x686d70, // grey
    config: 0xcac5c1, // light grey
    error: Colors.DarkRed,
    success: Colors.DarkGreen,
    warning: Colors.Gold,
  },
  LarryMessages: {
    gameCrash: `${LarryEmoji.skull} Game stopped due to an issue [Report it in Larry Land](<${urls.guildInvite}>).`,
    noPlayers: `${LarryEmoji.skull} Nobody played that round. Ending game.`,
    notPlayer: `${LarryEmoji.cross} You are not in this game!`,
    notHost: `${LarryEmoji.cross} Only the game host can do this.`,
    memberRequired: `${LarryEmoji.cross} You must be a member of [Larry Land](<${urls.guildInvite}>) to do this`,
  },
  LarryEmoji: LarryEmoji,
};
