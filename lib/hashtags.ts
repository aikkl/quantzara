import type { Category } from "./types";

// 60 hashtags per content style (480 total). The first 5 of each list are that style's defaults.
export const HASHTAGS: Record<Category, string[]> = {
  rihan: [
    "#rihan", "#fyp", "#foryou", "#viral", "#explore",
    "#foryoupage", "#trending", "#fypシ", "#viralvideo", "#reels",
    "#shorts", "#tiktok", "#instagood", "#reelsinstagram", "#explorepage",
    "#trend", "#viralreels", "#youtubeshorts", "#shortsvideo", "#fypage",
    "#foryourpage", "#viraltiktok", "#trendingnow", "#mustwatch", "#watchthis",
    "#dailyvideo", "#newvideo", "#contentcreator", "#creator", "#videooftheday",
    "#instadaily", "#reelitfeelit", "#reelsvideo", "#tiktokviral", "#fy",
    "#fypviral", "#capcut", "#edit", "#edits", "#storytime",
    "#motivation", "#inspiration", "#mindset", "#lifestyle", "#daily",
    "#vibes", "#goodvibes", "#lifehacks", "#learnontiktok", "#didyouknow",
    "#facts", "#interesting", "#mindblown", "#wow", "#amazing",
    "#bestoftheday", "#explorer", "#discover", "#feature", "#follow",
  ],
  founderx: [
    "#founderx", "#founderstories", "#startup", "#entrepreneur", "#founder",
    "#startuplife", "#entrepreneurship", "#founderlife", "#startupstory", "#businessstory",
    "#techfounder", "#siliconvalley", "#startupfounder", "#buildinpublic", "#bootstrapped",
    "#venturecapital", "#startupadvice", "#entrepreneurmindset", "#businesstips", "#successstory",
    "#elonmusk", "#markzuckerberg", "#billgates", "#stevejobs", "#jeffbezos",
    "#jensenhuang", "#samaltman", "#brianchesky", "#evanspiegel", "#jackma",
    "#techhistory", "#startuphistory", "#garagestartup", "#dormroomstartup", "#howitstarted",
    "#beforetheywerefamous", "#youngfounders", "#unicorn", "#unicornstartup", "#tech",
    "#business", "#motivation", "#entrepreneurmotivation", "#successmindset", "#hustle",
    "#grind", "#ceo", "#ceolife", "#leadership", "#innovation",
    "#productmarketfit", "#pivot", "#ycombinator", "#founderadvice", "#startuptips",
    "#businessmindset", "#smallbusiness", "#sidehustle", "#buildabusiness", "#foundermindset",
  ],
  foundersoft: [
    "#foundersoft", "#founderstories", "#startup", "#entrepreneur", "#founder",
    "#startuplife", "#entrepreneurship", "#founderlife", "#startupstory", "#businessstory",
    "#techfounder", "#siliconvalley", "#startupfounder", "#buildinpublic", "#bootstrapped",
    "#venturecapital", "#startupadvice", "#entrepreneurmindset", "#businesstips", "#successstory",
    "#elonmusk", "#markzuckerberg", "#billgates", "#stevejobs", "#jeffbezos",
    "#jensenhuang", "#samaltman", "#brianchesky", "#evanspiegel", "#jackma",
    "#techhistory", "#startuphistory", "#garagestartup", "#dormroomstartup", "#howitstarted",
    "#beforetheywerefamous", "#youngfounders", "#unicorn", "#unicornstartup", "#tech",
    "#business", "#motivation", "#entrepreneurmotivation", "#successmindset", "#hustle",
    "#grind", "#ceo", "#ceolife", "#leadership", "#innovation",
    "#productmarketfit", "#pivot", "#ycombinator", "#founderadvice", "#startuptips",
    "#businessmindset", "#smallbusiness", "#sidehustle", "#buildabusiness", "#foundermindset",
  ],
  anime: [
    "#animetrading", "#tradingtok", "#futuresfour", "#learnwithanime", "#tradezara",
    "#animetok", "#animeedit", "#weebtrader", "#animestudy", "#animelesson",
    "#mangatrader", "#otakutrader", "#animefinance", "#tradinganime", "#animeexplains",
    "#kawaiitrader", "#animegirl", "#senpaitrading", "#animeclass", "#animeteacher",
    "#studyanime", "#animeacademy", "#chibitrader", "#animememes", "#animefyp",
    "#animeshorts", "#animereels", "#animecommunity", "#otaku", "#weeb",
    "#animeart", "#animevibes", "#akanetrades", "#hinatrades", "#shiontrades",
    "#tokitrades", "#animetips", "#tradingclass", "#animemotivation", "#animefans",
    "#animelover", "#japaneseanime", "#animeworld", "#animeedits", "#animelife",
    "#animeaesthetic", "#animestyle", "#animecharacter", "#moneyanime", "#financeanime",
    "#stockanime", "#chartanime", "#candlestickanime", "#animeinvesting", "#animequant",
    "#animedaytrader", "#animeforex", "#animefutures", "#waifutrader", "#animeschool",
  ],
  pro: [
    "#daytrading", "#futurestrading", "#priceaction", "#riskmanagement", "#tradingstrategy",
    "#smartmoney", "#ictconcepts", "#fairvaluegap", "#orderblocks", "#liquidity",
    "#marketstructure", "#supplyanddemand", "#tradingsetup", "#scalping", "#swingtrading",
    "#esfutures", "#nqfutures", "#nasdaqfutures", "#sp500", "#emini",
    "#microfutures", "#orderflow", "#volumeprofile", "#vwap", "#tradingview",
    "#chartanalysis", "#technicalanalysis", "#candlesticks", "#tradingjournal", "#backtesting",
    "#tradingplan", "#tradingdiscipline", "#propfirm", "#fundedtrader", "#fundedaccount",
    "#tradingrules", "#stoploss", "#takeprofit", "#riskreward", "#positionsizing",
    "#tradingpsychology", "#consistency", "#traderlife", "#traderlifestyle", "#tradingtips",
    "#tradingeducation", "#learntotrade", "#tradingforbeginners", "#forextrading", "#stockmarket",
    "#goldtrading", "#xauusd", "#crudeoil", "#indextrading", "#marketopen",
    "#newyorksession", "#londonsession", "#killzone", "#breakouttrading", "#trendtrading",
  ],
  languages: [
    "#tradingenespañol", "#tradingbrasil", "#borsa", "#tradingdeutsch", "#投資",
    "#traderlatino", "#inversiones", "#bolsadevalores", "#daytradebrasil", "#investimentos",
    "#mercadofinanceiro", "#borsaistanbul", "#yatırım", "#forextürkiye", "#tradingfrance",
    "#bourse", "#investir", "#börse", "#aktien", "#株",
    "#デイトレ", "#fx初心者", "#トレード", "#hinditrading", "#शेयरबाजार",
    "#stockmarketindia", "#nifty", "#banknifty", "#تداول", "#الأسهم",
    "#فوركس", "#تداول_العملات", "#tradingitalia", "#borsaitaliana", "#investimenti",
    "#tradingpolska", "#giełda", "#tradingindonesia", "#sahamindonesia", "#tradingvietnam",
    "#chứngkhoán", "#tradingphilippines", "#tradingnigeria", "#tradingsouthafrica", "#tradingkorea",
    "#주식", "#코인", "#трейдинг", "#биржа", "#股票",
    "#期货", "#交易", "#tradingmexico", "#tradingcolombia", "#tradingargentina",
    "#tradingespaña", "#tradingportugal", "#tradingnederland", "#tradingarabic", "#tradingturkey",
  ],
  traders: [
    "#tradinglegends", "#traderstory", "#marketwizards", "#tradinghistory", "#famoustraders",
    "#jesselivermore", "#paultudorjones", "#georgesoros", "#jimsimons", "#edseykota",
    "#richarddennis", "#turtletraders", "#lindaraschke", "#warrenbuffett", "#raydalio",
    "#stanleydruckenmiller", "#larrywilliams", "#markminervini", "#williamoneil", "#nicolasdarvas",
    "#munehisahomma", "#wallstreetlegends", "#legendarytraders", "#tradingicons", "#wallstreethistory",
    "#blackwednesday", "#crashof1987", "#medallionfund", "#renaissancetechnologies", "#hedgefund",
    "#hedgefundmanager", "#billionairetrader", "#traderbiography", "#tradingwisdom", "#tradingquotes",
    "#moneyquotes", "#investingquotes", "#wallstreetstories", "#financestories", "#moneylessons",
    "#tradinglessons", "#lessonsfromthegreats", "#trendfollowing", "#turtletradingrules", "#quanthistory",
    "#famousinvestors", "#investinglegends", "#thebigshort", "#michaelburry", "#johnpaulson",
    "#billackman", "#carlicahn", "#peterlynch", "#benjamingraham", "#richardwyckoff",
    "#wyckoffmethod", "#jessestories", "#reminiscencesofastockoperator", "#wallstreet", "#financehistory",
  ],
  tradezara: [
    "#algotrading", "#automatedtrading", "#nocodetrading", "#tradewithoutemotion", "#tradezaraapp",
    "#algorithmictrading", "#tradingbot", "#tradingbots", "#quanttrading", "#quantitativetrading",
    "#systematictrading", "#tradingautomation", "#backtest", "#strategybuilder", "#tradingsoftware",
    "#tradingplatform", "#fintech", "#aitrading", "#aitradingbot", "#machinelearningtrading",
    "#tradingai", "#automatemytrades", "#emotionlesstrading", "#disciplinedtrading", "#rulesbasedtrading",
    "#tradingalgorithm", "#webhooktrading", "#tradingviewalerts", "#tradovate", "#ninjatrader",
    "#tradingtools", "#tradertools", "#fintechstartup", "#techstartup", "#buildinpublic",
    "#futureoftrading", "#tradesmarter", "#smarttrading", "#tradingupgrade", "#tradinghack",
    "#tradingworkflow", "#optimizestrategy", "#strategyoptimization", "#walkforwardtest", "#montecarlo",
    "#riskengine", "#tradingdashboard", "#portfolioautomation", "#autotrader", "#signalautomation",
    "#alertautomation", "#tradingapi", "#quantdev", "#pythontrading", "#codelesstrading",
    "#botvsmanual", "#letthebottrade", "#tradeonautopilot", "#newagetrading", "#createoptimizebacktest",
  ],
};

export const defaultHashtags = (style: Category) => HASHTAGS[style].slice(0, 5);

/** 5 random hashtags from the style's pool, always different from the current set when possible. */
export function randomHashtags(style: Category, current: string[] = [], count = 5): string[] {
  const pool = HASHTAGS[style].filter((h) => !current.includes(h));
  const source = pool.length >= count ? pool : HASHTAGS[style];
  const picked = [...source];
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked.slice(0, count);
}
