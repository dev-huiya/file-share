// 코드에 쓰는 단어 목록. 영어는 정확히 4글자, 한국어는 정확히 2음절이어야 한다(test/codes.test.ts에서 검사).
// 영어 목록 일부는 EFF Diceware 단어 목록(CC BY 3.0)에서 골랐다.

const list = (text: string) => text.trim().split(/\s+/)

export const EN_WORDS = list(`
acid acre aide aloe amid aqua area army atom avid axis baby back bake ball band bank barn base bath
bead beam bean bear beat bell belt bend best bike bird blue boat body bold bolt bone book boot boss
bowl brew brim bulb busy buzz cafe cage cake call calm camp cane cape card care cart case cash cave
chef chip chop city clap claw clay clip club coal coat code coil coin cola cold colt comb cone cook
cool cope copy cord cork corn cost cozy crab crew crib crop crow cube cure curl dart dash data date
dawn deal dear deck deep deer desk dial dice dime dish dive dock doll dome door dose dove down draw
drum duck dune dusk dust duty each earl earn east easy echo edge epic even exam exit face fact fair
fall fame farm fast fawn feet fern film find fire fish five flag flap flat flip flow foam foil folk
font food foot fork form fort four free frog fuel full fund gain gala game gate gear gift girl give
glad glow glue goal goat gold golf gong good gown grab gray grid grin grip grow gulf hair half hall
halo hand harp hawk heap heat herb hero hike hill hint hive hold hole home hood hoof hook hope horn
host hour huge hush icon idea inch iron item jade jazz jean jeep join joke jolt judo july jump june
jury just keen keep kelp kick kiln kind king kite kiwi knee knit knob know lace lake lamb lamp land
lane lark lava lawn lead leaf lean left lego lens life lift lily lime line link lion lips list live
loaf lock loft logo long look loop luck lung lute made mail main malt many mare mark mask math maze
meal meet melt menu mesh mild milk mill mime mind mint mist moat mode mole monk mood moon moss moth
move much mule muse myth nail name navy near neat neck neon nest news next nice nine node noon nose
note oath oboe okay omen onyx opal open oval oven pace pack page palm park part pass path peak pear
perk pine pink pipe plan play plot plow plug plum plus poem poet polo pond pony pool port post pour
puff pull puma pump pure push quiz race rack raft rail rain ramp rank rare read real reed reef rest
rice rich ride ring rise risk road roar robe rock role roll roof room root rope rose rosy ruby rule
rush rust safe saga sage sail sake salt same sand save scan seal seat seed self send shed ship shoe
shop show side sign silk silo sing sink site size skip slab slam sled slim slot slow snap snow soap
sock soda sofa soft soil solo song soul soup spin spot star stay stem step stew stir stop suit surf
swan swim taco tail take tale talk tall tank tape task taxi teal team tent term test text tick tide
tidy tile time tiny toad tofu tone tool tour town trap tray tree trek trio trip true tuba tube tuna
turf turn twig twin undo unit user vase vast veil verb vest view vine visa volt wade wake walk wall
wand warm wash wasp wave wavy weld well west whip wide wild wind wine wing wink wire wise wish wolf
wood wool word work worm wrap yard yarn year yoga yolk zero zinc zone zoom
`)

export const KO_ADJECTIVES = list(`
빨간 파란 노란 하얀 까만 작은 넓은 높은 깊은 얇은 둥근 밝은 맑은 좋은 예쁜 귀한 착한 순한 바쁜 빠른 느린 젊은 굵은 고운 매운 짧은 많은 붉은 푸른 검은 흐린 시원 따뜻
신난 웃는 자는 뛰는 나는 걷는 노는 우는 숨은 쉬는 먹는 졸린 멋진 쿨한 편한 강한 묘한 연한 진한 찬란 튼튼 싱싱 반짝 폭신 말랑 달콤 새콤 고소 바삭 촉촉 산뜻 포근 상큼
씩씩 똑똑 당당 용감 엉뚱 느긋 꼼꼼 활짝 두근 살랑
`)

export const KO_NOUNS = list(`
고래 사자 토끼 기린 여우 늑대 참새 제비 오리 거위 펭귄 수달 물개 하마 악어 거북 나비 꿀벌 개미 매미 상어 문어 새우 조개 연어 참치 멸치 판다 치타 표범 염소 당근 사슴
노루 담비 하늘 바다 구름 바람 호수 강물 폭포 계곡 들판 언덕 사막 초원 동굴 바위 모래 자갈 파도 노을 새벽 아침 저녁 한밤 달빛 별빛 햇살 안개 이슬 서리 눈꽃 번개 천둥
단풍 낙엽 나무 새싹 꽃잎 장미 튤립 국화 매화 벚꽃 연꽃 난초 이끼 버섯 사과 포도 딸기 수박 참외 레몬 망고 자두 살구 앵두 감귤 호두 땅콩 감자 양파 마늘 배추 상추 오이
가지 호박 부추 고추 생강 김밥 만두 국수 라면 우동 떡국 식빵 과자 사탕 초코 쿠키 푸딩 우유 커피 녹차 홍차 주스 식혜 치즈 버터 설탕 소금 후추 참깨 접시 그릇 냄비 주걱
국자 포크 수저 의자 책상 침대 소파 거울 시계 달력 액자 화분 양초 램프 전등 창문 커튼 지붕 계단 마루 벽돌 기둥 대문 열쇠 우산 장갑 모자 양말 신발 구두 부츠 외투 치마
바지 단추 지퍼 리본 반지 가방 지갑 배낭 상자 연필 볼펜 공책 가위 풀잎 편지 엽서 우표 신문 잡지 동화 소설 지도 기차 버스 택시 트럭 비행 로켓 위성 행성 우주 은하 태양
혜성 썰매 스키 축구 농구 야구 탁구 수영 등산 낚시 캠핑 소풍 여행 축제 생일 선물 풍선 폭죽 인형 로봇 퍼즐 팽이 그네 시소 피리 기타 장구 하프 첼로 노래 박수 웃음 미소
마음 행복 희망 용기 친구 이웃 가족 화가 시인 의사 요리 농부 선장 기사 왕자 공주 탐정 마법 요정 거인 용궁 성곽 마을 도시 시장 학교 서점 극장 공원 정원 온실 농장 목장
항구 등대 다리 터널 골목 광장 분수 우물 연못 종이 유리 구슬 보석 진주 수정 황금 은색 구리 자석 전구 엔진 톱니 나사 망치
`)
