import type { SeoLocale } from "@/lib/seo-content";

// Every statement here describes what the product does today. Before changing
// a claim, check: value basis = lib/scaleComparison.ts (range midpoint),
// sharing = lib/share-card.ts (three cards), journey = lib/art-journey.ts (this browser only), sources = backend recognition.
export type HomeLink = "scan" | "louvre" | "atlas";
type Faq = { q: string; a: string; link?: readonly [HomeLink, string] };
type Pair = readonly [string, string];

export type HomeCopy = {
  meta: { title: string; description: string };
  nav: { label: string; menu: string; language: string; how: string; value: string; museums: string; faq: string };
  scan: string; scanShort: string; begin: string;
  hero: { lines: readonly [string, string, string]; intro: string; guides: string; note: string; alt: string };
  qr: { summary: string; text: string; alt: string };
  presence: { title: string; note: string; units: readonly [string, string, string] };
  how: { label: string; title: string; lead: string; steps: readonly Pair[] };
  demo: { note: string; modesLabel: string; modes: readonly [string, string, string]; artist: string; title: string; meta: string; why: string; look: string; text: readonly { why: string; look: string }[]; cta: string };
  value: { title: string; lead: string; range: string; label: string; basis: string; alt: string; caption: string; surprise: string; question: string; categories: Record<string, string> };
  experience: { label: string; title: string; lead: string; features: readonly Pair[] };
  discovery: { label: string; title: string; artist: string; alt: string; look: string; missions: readonly string[]; reveal: string; clue: string; copy: string; copied: string; failed: string; share: string };
  sharing: { title: string; lead: string; journey: string; cards: readonly [alt: string, caption: string][]; note: string };
  trust: { title: string; lead: string; catalog: string; catalogText: string; ai: string; aiText: string };
  atlas: { label: string; title: string; lead: (count: number) => string; live: string; testing: string; all: string; browse: (count: number) => string; close: string; search: string; none: string; coverage: string; independent: string };
  faq: { label: string; title: string; lead: string; items: readonly Faq[] };
  end: { title: string; lead: string };
  footer: { tagline: string; guides: string; privacy: string };
};

export const HOME_COPY: Record<SeoLocale, HomeCopy> = {
  en: {
    meta: {
      title: "AI Museum Guide: Identify Art With Your Phone | ELYIO",
      description: "Point your phone at a painting. ELYIO identifies the artwork, tells its story and shows an indicative value. A free-to-start AI museum guide in your browser, no app or account needed.",
    },
    nav: { label: "Main", menu: "Menu", language: "Language", how: "How it works", value: "Art value", museums: "Museums", faq: "FAQ" },
    scan: "Scan an artwork", scanShort: "Scan", begin: "Begin your visit",
    hero: {
      lines: ["Art has secrets.", "Your camera", "unlocks them."],
      intro: "ELYIO is an AI museum guide in your phone’s browser. Point the camera at an artwork to identify it, read its story and see an indicative value.",
      guides: "Explore museum guides", note: "No download. No account. Free to start.",
      alt: "A museum visitor points her phone camera at a framed portrait.",
    },
    qr: { summary: "Open on your phone", text: "Scan this code with your phone to open the ELYIO scanner.", alt: "QR code that opens the ELYIO scanner" },
    presence: { title: "Museum guides, published and free to read", note: "Written by ELYIO. Not museum partnerships.", units: ["museums", "cities", "countries"] },
    how: {
      label: "AI artwork recognition", title: "Understand, don’t just identify.",
      lead: "A name and a date are only the beginning. ELYIO explains who made the work, when and how, why it matters and what to look at next.",
      steps: [["Open", "Start in your browser. Choose a museum if you like, or skip it."], ["Point", "Frame the whole artwork with your camera."], ["Discover", "Read the story, the details to notice and the value in context."], ["Continue", "Add the work to your visit, scan the next one, share your visit at the end."]],
    },
    demo: {
      note: "Interactive example, not a live recognition result.", modesLabel: "Explanation mode", modes: ["Normal", "Simple", "Kids"],
      artist: "Georges de La Tour", title: "The Cheat with the Ace of Diamonds", meta: "French Baroque · c. 1635–1638 · Oil on canvas",
      why: "Why it matters", look: "Look closer",
      text: [
        { why: "A card game becomes a study of trust and deceit. La Tour tells the whole plot through hands and sidelong glances.", look: "Follow the eyes from face to face, then find the one player who notices nothing." },
        { why: "Three people are working together to cheat a rich young man at cards.", look: "Check what the man on the left is hiding behind his back." },
        { why: "Somebody here is cheating! Can you work out who?", look: "Be a detective: find the secret cards, then find who is being tricked." },
      ],
      cta: "Try it with your camera",
    },
    value: {
      title: "What is this painting worth?", lead: "A number means more next to things you know.", range: "€2M–5M",
      label: "ELYIO indicative estimate — not an appraisal.",
      basis: "Illustrative example. It is not an auction, sale or insurance price, and the painting, held by the Louvre, is not for sale. Comparisons use the middle of the range, €3.5M, and approximate reference prices. Product names only give a sense of scale and imply no endorsement.",
      alt: "Illustration: the painting in a gilded frame above a red supercar.", caption: "The Cheat with the Ace of Diamonds, Georges de La Tour. Illustration.",
      surprise: "Surprise me", question: "Which would you choose, the painting or all of these?",
      categories: { luxury: "Luxury", tech: "Tech", food: "Food", everyday: "Everyday", city: "City life", pop: "Culture", kids: "For kids" },
    },
    experience: {
      label: "Interactive museum guide", title: "Make the museum your own.", lead: "Explore at your own pace, with short stories, things to look for and a record of what you found.",
      features: [["Three ways to understand", "Normal gives the cultural context, Simple uses plain words, and Kids turns looking into a game."], ["Look closer", "Each explanation points to something in front of you: a gesture, a material, a hidden detail."], ["Keep and share", "Add works to your visit, then share the whole visit as one card."]],
    },
    discovery: {
      label: "Try it: an example discovery", title: "The Arnolfini Portrait", artist: "Jan van Eyck, 1434 · The National Gallery, London",
      alt: "The Arnolfini Portrait by Jan van Eyck: a couple hold hands in a furnished room with a round mirror behind them.",
      look: "Look closer", missions: ["Find the round mirror.", "Count the people in the reflection.", "Spot the single burning candle."],
      reveal: "Reveal a clue", clue: "Besides the couple, the mirror shows two more figures in the doorway, standing where you are.",
      copy: "Copy this example", copied: "Example copied", failed: "Copying is not available in this browser.",
      share: "Jan van Eyck hid two more people in the mirror of The Arnolfini Portrait.",
    },
    sharing: {
      title: "You didn’t just visit a museum. You built your own art collection.",
      lead: "Turn one artwork or a whole visit into a card, then share it or save it as an image.",
      journey: "My Art Journey brings your visits together: museums, artworks, artists and favorites. It needs no account and stays in this browser only.",
      cards: [["Example card: I discovered Starry Night Over the Rhone by Vincent van Gogh, at the Musée d’Orsay, with an indicative estimate of €95M–130M.", "One artwork"], ["Example card: I discovered €188M–265M worth of art. Five artworks by five artists at the Musée d’Orsay, estimates available for four.", "A whole visit"]],
      note: "Example cards made by ELYIO from works in its catalog. Values are illustrative estimates, not appraisals; the works are not for sale.",
    },
    trust: {
      title: "Different sources. Clearly labelled.", lead: "ELYIO tells you where an answer comes from, so you know how far to trust it.",
      catalog: "Verified catalog", catalogText: "When your photo matches a work in our curated catalog, you see curated information about it. Catalogs are live in Paris, with the largest selection at the Louvre.",
      ai: "AI insight", aiText: "For other works, AI suggests a likely identification and context, labelled as AI. It can be wrong, and some works cannot be identified. Titles recognized outside the catalog are recorded and help us decide what to add next.",
    },
    atlas: {
      label: "Museum guides by city", title: "Explore the world’s museums.", lead: (count) => `${count} museum guides: what each collection holds, what to see and how to plan your time.`,
      live: "Live catalog", testing: "Catalog in testing", all: "Open the Museum Atlas", browse: (count) => `Browse all ${count} museums`, close: "Close the list", search: "Search by museum or city", none: "No museum matches your search.",
      coverage: "A guide page does not mean a verified catalog. Where there is no catalog, the scanner relies on AI insight.",
      independent: "ELYIO is an independent product and is not affiliated with or endorsed by the museums listed.",
    },
    faq: {
      label: "AI museum guide FAQ", title: "Everything you need to know.", lead: "A little preparation before your next visit.",
      items: [
        { q: "How can I identify a painting with my phone?", a: "Open ELYIO in your phone’s browser, allow the camera and frame the whole painting. If it is recognized, you see the title, the artist and the story behind it.", link: ["scan", "Open the scanner"] },
        { q: "Is there a free AI museum guide?", a: "ELYIO is free to start, and you can scan without an account. Our written museum guides are free to read as well.", link: ["atlas", "See all museum guides"] },
        { q: "Can AI estimate the value of a painting?", a: "ELYIO can show an indicative range for some works, with comparisons that make the scale easier to grasp. It is not an appraisal, a sale price or an insurance value." },
        { q: "Can I use ELYIO at the Louvre?", a: "Yes. The Louvre has our largest verified catalog. Works outside it can still receive an AI explanation, labelled as such.", link: ["louvre", "Read the Louvre guide"] },
        { q: "Does ELYIO work outside museums?", a: "Yes, you can scan a painting, sculpture or reproduction anywhere. Without a catalog match, the answer comes from AI and is labelled." },
        { q: "Is ELYIO suitable for children?", a: "Kids mode uses simpler explanations and turns looking into a game. We suggest using it together with an adult, who controls the phone and the camera permission." },
        { q: "Do I need to download an app?", a: "No. ELYIO runs in your mobile browser and needs an internet connection. You can refuse location access and choose a museum yourself." },
        { q: "How can I share my art discoveries?", a: "Add the works you like to your visit. ELYIO makes a card of a single artwork, of your whole visit or of your art journey, in a format for stories, posts or a square. You can share the image from your phone or save it." },
      ],
    },
    end: { title: "Take ELYIO to your next museum.", lead: "Your first discovery needs only the camera in your pocket." },
    footer: { tagline: "Independent museum companion", guides: "Museum guides", privacy: "Privacy" },
  },
  fr: {
    meta: {
      title: "Guide de musée IA : identifier une œuvre en photo | ELYIO",
      description: "Pointez votre téléphone vers un tableau : ELYIO identifie l’œuvre, raconte son histoire et donne une valeur indicative. Un guide de musée par IA, sans application ni compte.",
    },
    nav: { label: "Navigation principale", menu: "Menu", language: "Langue", how: "Comment ça marche", value: "Valeur des œuvres", museums: "Musées", faq: "FAQ" },
    scan: "Scanner une œuvre", scanShort: "Scanner", begin: "Commencer la visite",
    hero: {
      lines: ["L’art a ses secrets.", "Votre téléphone", "les révèle."],
      intro: "ELYIO est un guide de musée par IA, dans le navigateur de votre téléphone. Pointez l’appareil photo vers une œuvre pour l’identifier, découvrir son histoire et sa valeur indicative.",
      guides: "Explorer les guides de musées", note: "Sans téléchargement. Sans compte. Gratuit pour commencer.",
      alt: "Une visiteuse pointe son téléphone vers un portrait encadré dans un musée.",
    },
    qr: { summary: "Ouvrir sur votre téléphone", text: "Scannez ce code avec votre téléphone pour ouvrir le scanner ELYIO.", alt: "QR code qui ouvre le scanner ELYIO" },
    presence: { title: "Des guides de musées en libre accès", note: "Rédigés par ELYIO, sans partenariat avec les musées.", units: ["musées", "villes", "pays"] },
    how: {
      label: "Reconnaissance d’œuvres par IA", title: "Comprendre, pas seulement identifier.",
      lead: "Un nom et une date ne sont qu’un début. ELYIO explique qui a créé l’œuvre, quand et comment, pourquoi elle compte et ce qu’il faut regarder ensuite.",
      steps: [["Ouvrez", "Tout se passe dans le navigateur. Choisissez un musée, ou passez cette étape."], ["Cadrez", "Placez l’œuvre entière dans l’image."], ["Découvrez", "Son histoire, les détails à observer et sa valeur mise en perspective."], ["Continuez", "Ajoutez l’œuvre à votre visite, scannez la suivante, puis partagez votre visite."]],
    },
    demo: {
      note: "Exemple interactif, et non un résultat en direct.", modesLabel: "Mode d’explication", modes: ["Normal", "Simple", "Enfants"],
      artist: "Georges de La Tour", title: "Le Tricheur à l’as de carreau", meta: "Baroque français · vers 1635–1638 · Huile sur toile",
      why: "Pourquoi c’est important", look: "Regardez de plus près",
      text: [
        { why: "Une partie de cartes devient une étude de la confiance et du mensonge. La Tour raconte toute l’intrigue par les mains et les regards en coin.", look: "Suivez les regards d’un visage à l’autre, puis trouvez le joueur qui ne remarque rien." },
        { why: "Trois personnes s’entendent pour tricher et dépouiller un jeune homme riche.", look: "Regardez ce que l’homme de gauche cache dans son dos." },
        { why: "Quelqu’un triche ! Sauras-tu deviner qui ?", look: "Mène l’enquête : trouve les cartes secrètes, puis celui qui se fait piéger." },
      ],
      cta: "Essayer avec votre appareil photo",
    },
    value: {
      title: "Combien vaut ce tableau ?", lead: "Un chiffre parle mieux à côté de choses familières.", range: "2–5 M€",
      label: "Estimation indicative ELYIO — pas une expertise.",
      basis: "Exemple illustratif. Ce n’est ni un prix d’adjudication, ni un prix de vente, ni une valeur d’assurance, et le tableau, conservé au Louvre, n’est pas à vendre. Les comparaisons partent du milieu de la fourchette, 3,5 M€, et de prix de référence approximatifs. Les noms de produits donnent seulement un ordre de grandeur, sans lien avec les marques.",
      alt: "Illustration : le tableau dans un cadre doré, au-dessus d’une voiture de sport rouge.", caption: "Le Tricheur à l’as de carreau, Georges de La Tour. Illustration.",
      surprise: "Surprenez-moi", question: "Que choisiriez-vous : le tableau, ou tout cela ?",
      categories: { luxury: "Luxe", tech: "Technologie", food: "À table", everyday: "Quotidien", city: "En ville", pop: "Culture", kids: "Pour les enfants" },
    },
    experience: {
      label: "Guide de musée interactif", title: "Vivez le musée à votre façon.", lead: "Explorez à votre rythme, avec des récits courts, des détails à chercher et la trace de vos découvertes.",
      features: [["Trois façons de comprendre", "Normal donne le contexte culturel, Simple va à l’essentiel, Enfants transforme l’observation en jeu."], ["Regardez de plus près", "Chaque explication renvoie à ce que vous avez sous les yeux : un geste, une matière, un détail caché."], ["Gardez et partagez", "Ajoutez des œuvres à votre visite, puis partagez-la sous forme de carte."]],
    },
    discovery: {
      label: "À vous : un exemple de découverte", title: "Les Époux Arnolfini", artist: "Jan van Eyck, 1434 · National Gallery, Londres",
      alt: "Les Époux Arnolfini de Jan van Eyck : un couple se tient la main dans une chambre, un miroir rond derrière lui.",
      look: "Regardez de plus près", missions: ["Trouvez le miroir rond.", "Comptez les personnes dans le reflet.", "Repérez l’unique bougie allumée."],
      reveal: "Révéler un indice", clue: "En plus du couple, le miroir montre deux autres personnages à la porte, là où vous vous tenez.",
      copy: "Copier cet exemple", copied: "Exemple copié", failed: "La copie n’est pas disponible dans ce navigateur.",
      share: "Jan van Eyck a caché deux autres personnages dans le miroir des Époux Arnolfini.",
    },
    sharing: {
      title: "Plus qu’une visite au musée : votre propre collection d’art.",
      lead: "Faites d’une œuvre ou de toute une visite une carte à partager ou à enregistrer en image.",
      journey: "« Mon parcours artistique » réunit vos visites : musées, œuvres, artistes et favoris. Sans compte, et uniquement dans ce navigateur.",
      cards: [["Exemple de carte : J’ai découvert La Nuit étoilée de Vincent van Gogh au musée d’Orsay, estimation indicative de 95 à 130 M€.", "Une œuvre"], ["Exemple de carte : J’ai découvert 188 à 265 M€ d’œuvres d’art. Cinq œuvres de cinq artistes au musée d’Orsay, dont quatre avec une estimation.", "Toute une visite"]],
      note: "Exemples de cartes créées par ELYIO à partir d’œuvres de son catalogue. Les valeurs sont des estimations illustratives, pas des expertises ; les œuvres ne sont pas à vendre.",
    },
    trust: {
      title: "Des sources différentes, clairement indiquées.", lead: "ELYIO précise d’où vient chaque réponse, pour que vous sachiez quel crédit lui accorder.",
      catalog: "Catalogue vérifié", catalogText: "Si votre photo correspond à une œuvre de notre catalogue, vous consultez des informations sélectionnées par nos soins. Les catalogues sont actifs à Paris, le plus large étant celui du Louvre.",
      ai: "Éclairage IA", aiText: "Pour les autres œuvres, l’IA propose une identification probable et du contexte, signalés comme tels. Elle peut se tromper, et certaines œuvres restent non identifiées. Les titres reconnus hors catalogue sont enregistrés et nous aident à choisir les prochains ajouts.",
    },
    atlas: {
      label: "Guides de musées par ville", title: "Explorez les musées du monde.", lead: (count) => `${count} guides de musées : ce que contient chaque collection, que voir et comment organiser votre temps.`,
      live: "Catalogue actif", testing: "Catalogue en test", all: "Ouvrir l’Atlas des musées", browse: (count) => `Voir les ${count} musées`, close: "Fermer la liste", search: "Chercher un musée ou une ville", none: "Aucun musée ne correspond à votre recherche.",
      coverage: "Un guide ne signifie pas qu’il existe un catalogue vérifié. Sans catalogue, le scanner s’appuie sur l’éclairage IA.",
      independent: "ELYIO est un produit indépendant, sans affiliation avec les musées cités ni approbation de leur part.",
    },
    faq: {
      label: "FAQ du guide de musée IA", title: "Tout ce qu’il faut savoir.", lead: "De quoi préparer votre prochaine visite.",
      items: [
        { q: "Comment identifier un tableau avec mon téléphone ?", a: "Ouvrez ELYIO dans le navigateur de votre téléphone, autorisez l’appareil photo et cadrez le tableau en entier. S’il est reconnu, vous voyez son titre, son auteur et son histoire.", link: ["scan", "Ouvrir le scanner"] },
        { q: "Existe-t-il un guide de musée IA gratuit ?", a: "ELYIO est gratuit pour commencer, et vous pouvez scanner sans compte. Nos guides de musées sont eux aussi en lecture libre.", link: ["atlas", "Voir tous les guides de musées"] },
        { q: "L’IA peut-elle estimer la valeur d’un tableau ?", a: "Pour certaines œuvres, ELYIO affiche une fourchette indicative et des comparaisons qui aident à saisir l’ordre de grandeur. Ce n’est ni une expertise, ni un prix de vente, ni une valeur d’assurance." },
        { q: "Puis-je utiliser ELYIO au Louvre ?", a: "Oui. C’est au Louvre que notre catalogue vérifié est le plus large. Les autres œuvres peuvent recevoir une explication par IA, signalée comme telle.", link: ["louvre", "Lire le guide du Louvre"] },
        { q: "ELYIO fonctionne-t-il en dehors des musées ?", a: "Oui, vous pouvez scanner un tableau, une sculpture ou une reproduction n’importe où. Sans correspondance au catalogue, la réponse vient de l’IA et le mentionne." },
        { q: "ELYIO convient-il aux enfants ?", a: "Le mode Enfants simplifie les explications et transforme l’observation en jeu. Nous conseillons de l’utiliser avec un adulte, qui garde la main sur le téléphone et l’accès à l’appareil photo." },
        { q: "Faut-il télécharger une application ?", a: "Non. ELYIO fonctionne dans le navigateur mobile, avec une connexion internet. Vous pouvez refuser la localisation et choisir le musée vous-même." },
        { q: "Comment partager mes découvertes ?", a: "Ajoutez à votre visite les œuvres qui vous plaisent. ELYIO crée une carte pour une œuvre, pour toute la visite ou pour votre parcours artistique, au format story, post ou carré. Partagez l’image depuis votre téléphone ou enregistrez-la." },
      ],
    },
    end: { title: "Emmenez ELYIO dans votre prochain musée.", lead: "Pour une première découverte, l’appareil photo de votre poche suffit." },
    footer: { tagline: "Compagnon de musée indépendant", guides: "Guides de musées", privacy: "Confidentialité" },
  },
  "zh-hans": {
    meta: {
      title: "AI 博物馆导览：手机拍照识别名画与艺术品 | ELYIO",
      description: "用手机对准一幅画，ELYIO 即可识别作品、讲述背后的故事，并给出参考价值。免费开始使用的 AI 博物馆导览，无需下载应用，也无需注册。",
    },
    nav: { label: "主导航", menu: "菜单", language: "语言", how: "如何使用", value: "作品价值", museums: "博物馆", faq: "常见问题" },
    scan: "扫描艺术品", scanShort: "扫描", begin: "开始参观",
    hero: {
      lines: ["艺术藏着秘密，", "你的手机", "能为你揭开。"],
      intro: "ELYIO 是手机浏览器里的 AI 博物馆导览。把相机对准作品，就能认出它、读懂它的故事，并了解参考价值。",
      guides: "浏览博物馆指南", note: "无需下载，无需注册，免费开始。",
      alt: "一位参观者在博物馆里用手机对准一幅带框肖像画。",
    },
    qr: { summary: "在手机上打开", text: "用手机扫描二维码，打开 ELYIO 扫描器。", alt: "打开 ELYIO 扫描器的二维码" },
    presence: { title: "免费阅读的博物馆指南", note: "由 ELYIO 撰写，不代表与博物馆合作。", units: ["座博物馆", "座城市", "个国家"] },
    how: {
      label: "AI 艺术品识别", title: "不止认出，更要读懂。",
      lead: "名称和年代只是开始。ELYIO 会告诉你作品出自谁手、何时以何种技法完成、为何重要，以及接下来该看哪里。",
      steps: [["打开", "在浏览器中即可使用。可以先选博物馆，也可以跳过。"], ["对准", "让整件作品进入画面。"], ["发现", "了解作品的故事、值得留意的细节和价值参照。"], ["继续", "把作品加入参观记录，接着扫描下一件，最后分享这次参观。"]],
    },
    demo: {
      note: "互动示例，并非实时识别结果。", modesLabel: "讲解模式", modes: ["普通", "简易", "儿童"],
      artist: "乔治·德·拉图尔", title: "《方块 A 的作弊者》", meta: "法国巴洛克 · 约 1635–1638 年 · 布面油画",
      why: "为什么重要", look: "仔细看",
      text: [
        { why: "一场牌局成了对信任与欺骗的剖析。拉图尔只用手势和斜视的目光，就讲完了整个骗局。", look: "顺着每个人的目光看一圈，找出那个毫无察觉的玩家。" },
        { why: "三个人串通好，要在牌桌上骗一位富家少年的钱。", look: "看看左边的男人背后藏了什么。" },
        { why: "有人在作弊！你能猜出是谁吗？", look: "来当小侦探：先找到藏起来的牌，再找出谁被骗了。" },
      ],
      cta: "用相机试一试",
    },
    value: {
      title: "这幅画值多少钱？", lead: "把数字放到熟悉的事物旁边，才更容易理解。", range: "200万–500万欧元",
      label: "ELYIO 参考估值，并非专业鉴定。",
      basis: "此为示例。它不是拍卖价、成交价或保险价值；这幅画藏于卢浮宫，并不出售。比较以区间中点 350 万欧元和近似参考价格计算。产品名称仅用于说明规模，不代表与品牌有任何关联。",
      alt: "示意图：金色画框中的画作，下方是一辆红色跑车。", caption: "《方块 A 的作弊者》，乔治·德·拉图尔。示意图。",
      surprise: "换一组看看", question: "你会选这幅画，还是这些东西？",
      categories: { luxury: "奢侈品", tech: "数码", food: "美食", everyday: "日常", city: "城市生活", pop: "文化", kids: "儿童" },
    },
    experience: {
      label: "互动式博物馆导览", title: "按自己的方式逛博物馆。", lead: "按自己的节奏探索：简短的故事、值得寻找的细节，还有属于你的发现记录。",
      features: [["三种讲解方式", "普通模式介绍文化背景，简易模式通俗易懂，儿童模式把观察变成游戏。"], ["仔细观察", "每段讲解都指向你眼前的作品：一个手势、一种材质，或一处隐藏的细节。"], ["保存与分享", "把作品加入参观记录，再把整次参观做成一张卡片分享。"]],
    },
    discovery: {
      label: "试一试：发现示例", title: "《阿诺尔菲尼夫妇像》", artist: "扬·凡·艾克，1434 年 · 伦敦国家美术馆",
      alt: "扬·凡·艾克《阿诺尔菲尼夫妇像》：一对夫妇在房间里牵着手，身后墙上有一面圆镜。",
      look: "仔细看", missions: ["找到那面圆镜。", "数一数镜中有几个人。", "找出唯一点燃的蜡烛。"],
      reveal: "查看提示", clue: "除了这对夫妇，镜中还有两个人站在门口，正是你所站的位置。",
      copy: "复制此示例", copied: "示例已复制", failed: "此浏览器无法复制。",
      share: "扬·凡·艾克在《阿诺尔菲尼夫妇像》的镜子里，还藏了两个人。",
    },
    sharing: {
      title: "你不只是参观了博物馆，还建立了自己的艺术收藏。",
      lead: "把一件作品或整次参观做成卡片，分享出去或保存为图片。",
      journey: "“我的艺术之旅”汇集你的每次参观：博物馆、作品、艺术家和收藏。无需注册，仅保存在此浏览器中。",
      cards: [["示例卡片：我发现了文森特·梵高的《罗纳河上的星夜》，奥赛博物馆，参考估值 9500 万至 1.3 亿欧元。", "一件作品"], ["示例卡片：我邂逅了价值 1.88 亿至 2.65 亿欧元的艺术品。奥赛博物馆五位艺术家的五件作品，其中四件有估值。", "整次参观"]],
      note: "示例卡片由 ELYIO 根据其目录中的作品生成。数值为示意性估值，并非专业鉴定；作品不出售。",
    },
    trust: {
      title: "来源不同，标注清楚。", lead: "ELYIO 会说明答案来自哪里，让你知道可以信任到什么程度。",
      catalog: "已验证目录", catalogText: "照片与精选目录中的作品匹配时，你会看到精选整理的信息。目录已在巴黎上线，其中卢浮宫收录最多。",
      ai: "AI 解读", aiText: "对于其他作品，AI 会给出可能的识别结果和背景，并标明来自 AI。它可能出错，也有作品无法识别。目录之外识别出的作品名称会被记录，帮助我们决定接下来收录什么。",
    },
    atlas: {
      label: "按城市浏览博物馆指南", title: "探索世界各地的博物馆。", lead: (count) => `${count} 份博物馆指南：馆藏有什么、该看什么、如何安排时间。`,
      live: "目录已上线", testing: "目录测试中", all: "打开博物馆版图", browse: (count) => `查看全部 ${count} 座博物馆`, close: "收起列表", search: "按博物馆或城市搜索", none: "没有找到匹配的博物馆。",
      coverage: "有指南不代表有已验证目录。没有目录时，扫描结果来自 AI 解读。",
      independent: "ELYIO 是独立产品，与所列博物馆没有隶属关系，也未获其背书。",
    },
    faq: {
      label: "AI 博物馆导览常见问题", title: "你可能想知道的。", lead: "为下一次参观做点准备。",
      items: [
        { q: "如何用手机识别一幅画？", a: "在手机浏览器中打开 ELYIO，允许使用相机，并让整幅画进入画面。识别成功后，你会看到作品名称、作者和背后的故事。", link: ["scan", "打开扫描器"] },
        { q: "有免费的 AI 博物馆导览吗？", a: "ELYIO 可以免费开始使用，扫描无需注册。我们撰写的博物馆指南也可以免费阅读。", link: ["atlas", "查看全部博物馆指南"] },
        { q: "AI 能估算一幅画的价值吗？", a: "对部分作品，ELYIO 会显示参考区间，并用熟悉的事物作比较。它不是专业鉴定，也不是成交价或保险价值。" },
        { q: "在卢浮宫可以使用 ELYIO 吗？", a: "可以。卢浮宫是我们已验证目录中收录最多的博物馆。目录之外的作品也可能获得 AI 讲解，并会明确标注。", link: ["louvre", "阅读卢浮宫指南"] },
        { q: "在博物馆之外也能用吗？", a: "可以。无论在哪里，都可以扫描画作、雕塑或复制品。没有匹配到目录时，答案来自 AI，并会标注。" },
        { q: "ELYIO 适合孩子使用吗？", a: "儿童模式讲解更简单，还把观察变成游戏。建议由大人陪同使用，并由大人管理手机和相机权限。" },
        { q: "需要下载应用吗？", a: "不需要。ELYIO 在手机浏览器中运行，需要联网。你可以拒绝定位，自行选择博物馆。" },
        { q: "如何分享我的艺术发现？", a: "把喜欢的作品加入参观记录。ELYIO 可以为一件作品、整次参观或你的艺术之旅生成卡片，有竖版、帖子和方形三种尺寸。你可以用手机分享图片，也可以保存。" },
      ],
    },
    end: { title: "带上 ELYIO，去下一座博物馆。", lead: "口袋里的相机，就足以开启第一次发现。" },
    footer: { tagline: "独立的博物馆伙伴", guides: "博物馆指南", privacy: "隐私" },
  },
};
