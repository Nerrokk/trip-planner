/* 目的地与基础配置数据 */

export const STYLE_TAGS = [
  "海滨", "山川", "古城", "美食", "摄影", "夜生活", "文艺", "躺平", "徒步", "公路"
];

export const AVAILABILITY_OPTIONS = ["全程参与", "晚到 1 天", "早走 1 天", "时间待定"];

export const EXPENSE_CATEGORIES = [
  { id: "transport", name: "交通", color: "#E4572E", icon: "🚄" },
  { id: "stay", name: "住宿", color: "#2A9D8F", icon: "🏡" },
  { id: "food", name: "餐饮", color: "#E9A03B", icon: "🍜" },
  { id: "ticket", name: "门票", color: "#7A6FF0", icon: "🎫" },
  { id: "fun", name: "体验", color: "#4C9F70", icon: "🎡" },
  { id: "other", name: "其他", color: "#8D8378", icon: "🧾" }
];

export const ITEM_TYPES = {
  spot: { name: "景点", color: "#E4572E" },
  food: { name: "美食", color: "#E9A03B" },
  fun: { name: "体验", color: "#2A9D8F" },
  night: { name: "夜游", color: "#6C63C7" },
  transport: { name: "交通", color: "#6B7A8F" },
  stay: { name: "住宿", color: "#4C9F70" }
};

const P = {
  sunset: ["#F6B26B", "#E4572E"],
  sea: ["#7CC6C0", "#2A9D8F"],
  mountain: ["#A7C4A0", "#3E6B4F"],
  night: ["#8E8CD8", "#3B3566"],
  city: ["#E8B4A2", "#B4553F"],
  lake: ["#8FC7E8", "#2F6F9F"]
};

export const CITIES = [
  {
    id: "xiamen",
    name: "厦门",
    region: "福建 · 海上花园",
    tagline: "海风、老别墅，和一杯喝到日落冰咖啡",
    tags: ["海滨", "文艺", "美食", "摄影"],
    avgCost: 2300,
    bestMonths: [3, 4, 5, 9, 10, 11, 12],
    palette: P.sea,
    highlights: ["鼓浪屿老别墅", "环岛路骑行", "沙坡尾日落"],
    spots: [
      { title: "鼓浪屿老别墅漫游", place: "鼓浪屿", type: "spot", cost: 50, duration: "3h", desc: "拐进没有游客的小巷，看百年领事馆的三角梅" },
      { title: "日光岩看海", place: "鼓浪屿", type: "spot", cost: 50, duration: "1.5h", desc: "全岛制高点，把红屋顶和海一次收进相机" },
      { title: "环岛路电动车骑行", place: "环岛路", type: "fun", cost: 60, duration: "2.5h", desc: "从曾厝垵一路骑到黄厝，海风管够" },
      { title: "沙坡尾艺术西区", place: "沙坡尾", type: "spot", cost: 0, duration: "2h", desc: "旧厂房改造的创意街区，涂鸦和咖啡店" },
      { title: "曾厝垵夜市扫街", place: "曾厝垵", type: "food", cost: 70, duration: "2h", desc: "土笋冻、沙茶面、海蛎煎，一家一家吃过去" },
      { title: "南普陀寺后山", place: "南普陀", type: "spot", cost: 0, duration: "1.5h", desc: "爬五老峰，俯瞰厦大和海" },
      { title: "八市海鲜市场", place: "八市", type: "food", cost: 90, duration: "2h", desc: "本地人的菜场，挑完海鲜找店加工" },
      { title: "集美学村", place: "集美", type: "spot", cost: 0, duration: "2h", desc: "嘉庚建筑的红砖白石，出片率极高" },
      { title: "黄厝海滩日出", place: "黄厝", type: "spot", cost: 0, duration: "1.5h", desc: "5 点起床的浪漫，看太阳从海平面冒头" },
      { title: "中山路骑楼夜逛", place: "中山路", type: "night", cost: 40, duration: "2h", desc: "南洋骑楼亮灯之后，整条街都温柔了" },
      { title: "海堤路海上地铁", place: "集美", type: "transport", cost: 10, duration: "1h", desc: "地铁 1 号线跨海段，像开进电影里" },
      { title: "厦大芙蓉隧道", place: "厦门大学", type: "spot", cost: 0, duration: "1h", desc: "需要提前预约，隧道里全是毕业季的涂鸦" }
    ]
  },
  {
    id: "dali",
    name: "大理",
    region: "云南 · 风花雪月",
    tagline: "苍山雪、洱海月，把时间调成 0.5 倍速",
    tags: ["山川", "文艺", "躺平", "摄影"],
    avgCost: 2600,
    bestMonths: [3, 4, 5, 9, 10, 11],
    palette: P.lake,
    highlights: ["洱海环湖", "喜洲稻田", "苍山日落"],
    spots: [
      { title: "洱海环湖骑行", place: "洱海生态廊道", type: "fun", cost: 80, duration: "3h", desc: "从才村骑到喜洲，一侧是山一侧是海" },
      { title: "喜洲古镇稻田", place: "喜洲", type: "spot", cost: 0, duration: "2h", desc: "白族三坊一照壁，稻田里拍毕业照" },
      { title: "双廊日落", place: "双廊", type: "spot", cost: 0, duration: "2h", desc: "太阳落进洱海，适合坐着发呆" },
      { title: "苍山感通索道", place: "苍山", type: "spot", cost: 160, duration: "3h", desc: "云在脚下走，松林里的空气是甜的" },
      { title: "大理古城人民路", place: "大理古城", type: "night", cost: 50, duration: "2.5h", desc: "小酒馆、手作摊和街头歌手" },
      { title: "崇圣寺三塔", place: "大理古城北", type: "spot", cost: 75, duration: "1.5h", desc: "三塔倒影，教科书级的取景" },
      { title: "龙龛码头日出", place: "龙龛", type: "spot", cost: 0, duration: "1h", desc: "海鸥、木栈道和早起的人" },
      { title: "寂照庵素斋", place: "苍山", type: "food", cost: 30, duration: "1.5h", desc: "中国最文艺的尼姑庵，多肉满院" },
      { title: "沙溪古镇", place: "剑川", type: "spot", cost: 60, duration: "4h", desc: "茶马古道上幸存的集市，适合住一晚" },
      { title: "床单厂艺术区", place: "大理古城", type: "spot", cost: 0, duration: "1.5h", desc: "旧厂房里的独立书店和展览" },
      { title: "者摩山风车", place: "者摩山", type: "night", cost: 40, duration: "2h", desc: "看整座城市的灯亮起来" },
      { title: "才村码头晚风", place: "才村", type: "spot", cost: 0, duration: "1h", desc: "离古城最近的洱海，适合散步" }
    ]
  },
  {
    id: "qingdao",
    name: "青岛",
    region: "山东 · 啤酒与海",
    tagline: "红瓦绿树，塑料袋装的散啤和咸咸的风",
    tags: ["海滨", "美食", "摄影", "夜生活"],
    avgCost: 2400,
    bestMonths: [5, 6, 7, 8, 9, 10],
    palette: P.sunset,
    highlights: ["八大关", "小麦岛日落", "啤酒屋"],
    spots: [
      { title: "栈桥听海", place: "栈桥", type: "spot", cost: 0, duration: "1.5h", desc: "青岛的起点，海鸥在冬天最给面子" },
      { title: "八大关压马路", place: "八大关", type: "spot", cost: 0, duration: "2.5h", desc: "每条街种一种树，随手拍都是画" },
      { title: "小鱼山俯瞰老城", place: "小鱼山", type: "spot", cost: 15, duration: "1.5h", desc: "红瓦、绿树、碧海、蓝天，一次看全" },
      { title: "啤酒博物馆", place: "登州路", type: "fun", cost: 60, duration: "2h", desc: "门票含两杯原浆，喝完更爱青岛" },
      { title: "台东夜市", place: "台东", type: "food", cost: 70, duration: "2h", desc: "烤冷面、锅贴、海鲜小串" },
      { title: "崂山北九水", place: "崂山", type: "spot", cost: 95, duration: "4h", desc: "山涧水声一路相伴" },
      { title: "小麦岛日落", place: "小麦岛", type: "spot", cost: 0, duration: "2h", desc: "草坪、海堤和橘色的落日" },
      { title: "大学路咖啡", place: "大学路", type: "food", cost: 45, duration: "1.5h", desc: "红墙转角，青岛最出名的机位" },
      { title: "圣弥厄尔教堂", place: "浙江路", type: "spot", cost: 10, duration: "1h", desc: "哥特式双塔，老城中心" },
      { title: "金沙滩踩浪", place: "黄岛", type: "spot", cost: 0, duration: "3h", desc: "沙细到像面粉，适合疯跑" },
      { title: "团岛市场加工海鲜", place: "团岛", type: "food", cost: 100, duration: "2h", desc: "买完找店加工，人均很友好" },
      { title: "情人坝夜景", place: "奥帆中心", type: "night", cost: 0, duration: "1.5h", desc: "灯塔、海面和城市灯光" }
    ]
  },
  {
    id: "chongqing",
    name: "重庆",
    region: "重庆 · 8D 山城",
    tagline: "轻轨穿楼、火锅沸腾，导航都会迷路的城市",
    tags: ["美食", "夜生活", "摄影", "城市"],
    avgCost: 2100,
    bestMonths: [3, 4, 5, 9, 10, 11],
    palette: P.night,
    highlights: ["洪崖洞夜景", "轻轨穿楼", "九宫格火锅"],
    spots: [
      { title: "洪崖洞夜景", place: "沧白路", type: "night", cost: 0, duration: "1.5h", desc: "千与千寻同款吊脚楼，蓝调时刻最好看" },
      { title: "李子坝轻轨穿楼", place: "李子坝", type: "spot", cost: 3, duration: "1h", desc: "站在观景台等一班穿楼而过的列车" },
      { title: "鹅岭二厂", place: "鹅岭", type: "spot", cost: 0, duration: "2h", desc: "旧印刷厂，天台能看两江" },
      { title: "长江索道过江", place: "新华路", type: "fun", cost: 30, duration: "1h", desc: "在空中跨过长江，山城立体感拉满" },
      { title: "南山一棵树", place: "南山", type: "night", cost: 30, duration: "1.5h", desc: "看渝中半岛亮灯，像一块发光的积木" },
      { title: "山城步道", place: "中兴路", type: "spot", cost: 0, duration: "2h", desc: "爬坡上坎，老重庆的生活切片" },
      { title: "磁器口古镇", place: "沙坪坝", type: "spot", cost: 0, duration: "2.5h", desc: "麻花、陈麻花，还有更麻的花" },
      { title: "九宫格老火锅", place: "解放碑", type: "food", cost: 110, duration: "2h", desc: "微辣是重庆人最后的温柔" },
      { title: "川美涂鸦街", place: "黄桷坪", type: "spot", cost: 0, duration: "1.5h", desc: "整条街都是毕业生留下的颜色" },
      { title: "十八梯", place: "较场口", type: "spot", cost: 0, duration: "1.5h", desc: "新修的老街，夜景很上头" },
      { title: "朝天门码头", place: "朝天门", type: "night", cost: 0, duration: "1h", desc: "两江交汇，江风把火锅味吹散" },
      { title: "交通茶馆", place: "黄桷坪", type: "food", cost: 15, duration: "1h", desc: "老茶馆喝盖碗茶，时间停在上世纪" }
    ]
  },
  {
    id: "changsha",
    name: "长沙",
    region: "湖南 · 烟火不夜城",
    tagline: "凌晨两点还堵车的城市，快乐很便宜",
    tags: ["美食", "夜生活", "文艺", "城市"],
    avgCost: 1900,
    bestMonths: [3, 4, 5, 9, 10, 11],
    palette: P.sunset,
    highlights: ["橘子洲", "岳麓山", "文和友"],
    spots: [
      { title: "橘子洲头", place: "橘子洲", type: "spot", cost: 0, duration: "2h", desc: "湘江中间的长岛，适合吹风" },
      { title: "岳麓山看城", place: "岳麓山", type: "spot", cost: 0, duration: "3h", desc: "爬到山顶，整座长沙在脚下" },
      { title: "湖南大学红楼", place: "岳麓山下", type: "spot", cost: 0, duration: "1.5h", desc: "没有围墙的大学，红砖建筑很上镜" },
      { title: "超级文和友", place: "海信广场", type: "food", cost: 90, duration: "2h", desc: "把八十年代的长沙搬进商场" },
      { title: "太平老街", place: "五一商圈", type: "food", cost: 60, duration: "2h", desc: "臭豆腐、糖油粑粑，一条街吃到底" },
      { title: "茶颜悦色", place: "全城", type: "food", cost: 20, duration: "0.5h", desc: "来长沙的第一杯和最后一杯" },
      { title: "谢子龙影像馆", place: "洋湖", type: "spot", cost: 0, duration: "2h", desc: "清水混凝土建筑，看展顺便拍照" },
      { title: "湘江夜游", place: "橘子洲", type: "night", cost: 80, duration: "1.5h", desc: "两岸灯光秀，江风很舒服" },
      { title: "坡子街夜宵", place: "坡子街", type: "night", cost: 70, duration: "2h", desc: "小龙虾配冰啤酒，毕业生标配" },
      { title: "后湖艺术园", place: "岳麓", type: "spot", cost: 0, duration: "2h", desc: "湖边的工作室和咖啡店" },
      { title: "五一广场", place: "五一广场", type: "night", cost: 0, duration: "1h", desc: "凌晨依然人山人海" },
      { title: "洋湖湿地", place: "洋湖", type: "spot", cost: 0, duration: "2h", desc: "城市边缘的草地和芦苇" }
    ]
  },
  {
    id: "chuanxi",
    name: "川西",
    region: "四川 · 雪山与草原",
    tagline: "一路向西，公路尽头是雪山和自由",
    tags: ["山川", "公路", "徒步", "摄影"],
    avgCost: 3200,
    bestMonths: [5, 6, 7, 8, 9, 10],
    palette: P.mountain,
    highlights: ["四姑娘山", "鱼子西日落", "稻城亚丁"],
    spots: [
      { title: "成都集合吃火锅", place: "成都", type: "food", cost: 90, duration: "2h", desc: "出发前最后一顿城市烟火" },
      { title: "四姑娘山双桥沟", place: "小金", type: "spot", cost: 150, duration: "4h", desc: "雪山、草甸、原始森林一次看齐" },
      { title: "丹巴藏寨", place: "丹巴", type: "spot", cost: 50, duration: "3h", desc: "碉楼散在山坡上，像童话" },
      { title: "塔公草原", place: "康定", type: "spot", cost: 20, duration: "2h", desc: "雅拉雪山下的草原和经幡" },
      { title: "新都桥摄影天堂", place: "新都桥", type: "spot", cost: 0, duration: "2h", desc: "光影在河谷里流动" },
      { title: "鱼子西日落", place: "新都桥", type: "night", cost: 40, duration: "2h", desc: "360 度雪山观景台，日落封神" },
      { title: "稻城亚丁徒步", place: "稻城", type: "fun", cost: 270, duration: "6h", desc: "牛奶海和五色海，走一次记一辈子" },
      { title: "理塘天空之城", place: "理塘", type: "spot", cost: 0, duration: "2h", desc: "世界高城，云低得像能摸到" },
      { title: "折多山垭口", place: "康定", type: "spot", cost: 0, duration: "1h", desc: "康巴第一关，下车就被风吹醒" },
      { title: "泸定桥", place: "泸定", type: "spot", cost: 10, duration: "1h", desc: "铁索桥晃起来，历史突然很近" },
      { title: "磨西古镇", place: "海螺沟", type: "stay", cost: 0, duration: "2h", desc: "雪山脚下的小镇，适合住一晚" },
      { title: "康定情歌城", place: "康定", type: "night", cost: 0, duration: "1.5h", desc: "折多河穿城而过，夜晚很热闹" }
    ]
  }
];

export const CITY_MAP = Object.fromEntries(CITIES.map((c) => [c.id, c]));

export const EXPENSE_CATEGORY_MAP = Object.fromEntries(
  EXPENSE_CATEGORIES.map((c) => [c.id, c])
);
