"""
택배사 코드 정보
쿠팡 API 문서에서 제공하는 택배사 코드 참고 정보
"""
from typing import Dict, List, Optional

# 택배사 코드 정보
DELIVERY_COMPANIES: Dict[str, Dict[str, any]] = {
    "HYUNDAI": {
        "name": "롯데택배",
        "tracking_length": [10, 12, 13],
        "example": ["3213084895", "200016500003"]
    },
    "KGB": {
        "name": "로젠택배",
        "tracking_length": [10, 11],
        "example": ["8073002735", "20286005541"]
    },
    "EPOST": {
        "name": "우체국",
        "tracking_length": [13],
        "example": ["6900004147609"]
    },
    "HANJIN": {
        "name": "한진택배",
        "tracking_length": [10, 12],
        "example": ["1547827315", "300000010634"]
    },
    "CJGLS": {
        "name": "CJ대한통운",
        "tracking_length": [10, 12],
        "example": ["1234567890", "680405450931"]
    },
    "KDEXP": {
        "name": "경동택배",
        "tracking_length": list(range(8, 17)),
        "example": ["1698100690123456", "12345678"]
    },
    "DIRECT": {
        "name": "업체직송",
        "tracking_length": None,  # 임의의 숫자
        "example": ["202012250930"]
    },
    "ILYANG": {
        "name": "일양택배",
        "tracking_length": list(range(8, 17)),
        "example": ["12345678903", "12345678"]
    },
    "CHUNIL": {
        "name": "천일특송",
        "tracking_length": [11],
        "example": ["21012345678"]
    },
    "AJOU": {
        "name": "아주택배",
        "tracking_length": None,
        "example": []
    },
    "CSLOGIS": {
        "name": "SC로지스",
        "tracking_length": None,
        "example": []
    },
    "DAESIN": {
        "name": "대신택배",
        "tracking_length": [13],
        "example": []
    },
    "CVS": {
        "name": "CVS택배",
        "tracking_length": [10, 12],
        "example": []
    },
    "HDEXP": {
        "name": "합동택배",
        "tracking_length": list(range(8, 17)),
        "example": ["1698100690123456", "12345678"]
    },
    "DHL": {
        "name": "DHL",
        "tracking_length": [10, 13, 20],
        "example": ["6086686653", "RX614299816DE", "GM565322306000172451", "JD014600002115254689"]
    },
    "UPS": {
        "name": "UPS",
        "tracking_length": [18, 9],
        "example": ["1Z602A6E0326718825", "772523220"]
    },
    "FEDEX": {
        "name": "FEDEX",
        "tracking_length": [12, 15],
        "example": ["632431209715", "957465877646062"]
    },
    "REGISTPOST": {
        "name": "우편등기",
        "tracking_length": [13],
        "example": []
    },
    "EMS": {
        "name": "우체국 EMS",
        "tracking_length": [13],
        "example": ["RA151630799KR"]
    },
    "TNT": {
        "name": "TNT",
        "tracking_length": [9, 13],
        "example": ["170171225", "GE829867023WW"]
    },
    "USPS": {
        "name": "USPS",
        "tracking_length": [10, 13, 20, 22, 26],
        "example": ["92748999983444513018636497"]
    },
    "IPARCEL": {
        "name": "i-parcel",
        "tracking_length": [17],
        "example": ["AEIIND20000448532", "210056227601526US"]
    },
    "GSMNTON": {
        "name": "GSM NtoN",
        "tracking_length": None,
        "example": []
    },
    "SWGEXP": {
        "name": "성원글로벌",
        "tracking_length": None,
        "example": ["PEDE50012365", "PEUS50000001"]
    },
    "PANTOS": {
        "name": "범한판토스",
        "tracking_length": [12],
        "example": []
    },
    "ACIEXPRESS": {
        "name": "ACI Express",
        "tracking_length": [12, 13],
        "example": ["6063424888883"]
    },
    "DAEWOON": {
        "name": "대운글로벌",
        "tracking_length": None,
        "example": []
    },
    "AIRBOY": {
        "name": "에어보이익스프레스",
        "tracking_length": None,
        "example": []
    },
    "KGLNET": {
        "name": "KGL네트웍스",
        "tracking_length": None,
        "example": []
    },
    "KUNYOUNG": {
        "name": "건영택배",
        "tracking_length": [10],
        "example": []
    },
    "SLX": {
        "name": "SLX택배",
        "tracking_length": [12],
        "example": ["200016500003"]
    },
    "HONAM": {
        "name": "우리택배",
        "tracking_length": None,
        "example": []
    },
    "LINEEXPRESS": {
        "name": "LineExpress",
        "tracking_length": [13],
        "example": ["6063032562343"]
    },
    "TWOFASTEXP": {
        "name": "2FastsExpress",
        "tracking_length": [10, 12, 13],
        "example": []
    },
    "HPL": {
        "name": "한의사랑택배",
        "tracking_length": [10, 12],
        "example": []
    },
    "GOODSTOLUCK": {
        "name": "굿투럭",
        "tracking_length": None,
        "example": []
    },
    "KOREXG": {
        "name": "CJ대한통운특",
        "tracking_length": None,
        "example": []
    },
    "HANDEX": {
        "name": "한덱스",
        "tracking_length": None,
        "example": []
    },
    "BGF": {
        "name": "BGF포스트",
        "tracking_length": [10, 12],
        "example": []
    },
    "ECMS": {
        "name": "ECMS익스프레스",
        "tracking_length": [16],
        "example": ["ESFSZ11000047679"]
    },
    "WONDERS": {
        "name": "원더스퀵",
        "tracking_length": [15],
        "example": []
    },
    "YONGMA": {
        "name": "용마로지스",
        "tracking_length": None,
        "example": []
    },
    "SEBANG": {
        "name": "세방택배",
        "tracking_length": [13],
        "example": []
    },
    "NHLOGIS": {
        "name": "농협택배",
        "tracking_length": None,
        "example": []
    },
    "LOTTEGLOBAL": {
        "name": "롯데글로벌",
        "tracking_length": None,
        "example": []
    },
    "GSIEXPRESS": {
        "name": "GSI익스프레스",
        "tracking_length": [13],
        "example": []
    },
    "EFS": {
        "name": "EFS",
        "tracking_length": [18],
        "example": ["802279800499118623"]
    },
    "DHLGLOBALMAIL": {
        "name": "DHL GlobalMail",
        "tracking_length": None,
        "example": []
    },
    "GPSLOGIX": {
        "name": "GPS로직",
        "tracking_length": None,
        "example": []
    },
    "CRLX": {
        "name": "시알로지텍",
        "tracking_length": [12, 13],
        "example": []
    },
    "BRIDGE": {
        "name": "브리지로지스",
        "tracking_length": None,
        "example": []
    },
    "HOMEINNOV": {
        "name": "홈이노베이션로지스",
        "tracking_length": [12],
        "example": []
    },
    "CWAY": {
        "name": "씨웨이",
        "tracking_length": [12, 13],
        "example": []
    },
    "GNETWORK": {
        "name": "자이언트",
        "tracking_length": [15],
        "example": []
    },
    "ACEEXP": {
        "name": "ACE Express",
        "tracking_length": [13],
        "example": []
    },
    "WEVILL": {
        "name": "우리동네택배",
        "tracking_length": [12],
        "example": []
    },
    "FOREVERPS": {
        "name": "퍼레버택배",
        "tracking_length": [11],
        "example": []
    },
    "WARPEX": {
        "name": "워펙스",
        "tracking_length": [12],
        "example": []
    },
    "QXPRESS": {
        "name": "큐익스프레스",
        "tracking_length": [10, 12],
        "example": []
    },
    "SMARTLOGIS": {
        "name": "스마트로지스",
        "tracking_length": [12, 13],
        "example": []
    },
    "HOMEPICK": {
        "name": "홈픽택배",
        "tracking_length": [12],
        "example": []
    },
    "GTSLOGIS": {
        "name": "GTS로지스",
        "tracking_length": None,
        "example": []
    },
    "ESTHER": {
        "name": "에스더쉬핑",
        "tracking_length": None,
        "example": []
    },
    "INTRAS": {
        "name": "로토스",
        "tracking_length": None,
        "example": []
    },
    "EUNHA": {
        "name": "은하쉬핑",
        "tracking_length": None,
        "example": []
    },
    "UFREIGHT": {
        "name": "유프레이트 코리아",
        "tracking_length": None,
        "example": []
    },
    "LSERVICE": {
        "name": "엘서비스",
        "tracking_length": [11, 12, 13],
        "example": []
    },
    "TPMLOGIS": {
        "name": "로지스밸리",
        "tracking_length": None,
        "example": []
    },
    "ZENIELSYSTEM": {
        "name": "제니엘시스템",
        "tracking_length": [15],
        "example": []
    },
    "ANYTRACK": {
        "name": "애니트랙",
        "tracking_length": None,
        "example": []
    },
    "JLOGIST": {
        "name": "제이로지스트",
        "tracking_length": [12],
        "example": []
    },
    "CHAINLOGIS": {
        "name": "두발히어로(4시간당일택배)",
        "tracking_length": list(range(9, 16)),
        "example": []
    },
    "QRUN": {
        "name": "큐런",
        "tracking_length": [12],
        "example": []
    },
    "FRESHSOLUTIONS": {
        "name": "프레시솔루션",
        "tracking_length": None,
        "example": []
    },
    "HIVECITY": {
        "name": "하이브시티",
        "tracking_length": [10, 12],
        "example": []
    },
    "HANSSEM": {
        "name": "한샘",
        "tracking_length": None,
        "example": []
    },
    "SFC": {
        "name": "SFC(Santai)",
        "tracking_length": None,
        "example": []
    },
    "JNET": {
        "name": "J-NET",
        "tracking_length": None,
        "example": []
    },
    "GENIEGO": {
        "name": "지니고",
        "tracking_length": [12],
        "example": []
    },
    "PANASIA": {
        "name": "판아시아",
        "tracking_length": None,
        "example": []
    },
    "ELIAN": {
        "name": "elianpost",
        "tracking_length": None,
        "example": []
    },
    "LOTTECHILSUNG": {
        "name": "롯데칠성",
        "tracking_length": None,
        "example": []
    },
    "SBGLS": {
        "name": "SBGLS",
        "tracking_length": None,
        "example": []
    },
    "ALLTAKOREA": {
        "name": "올타코리아",
        "tracking_length": None,
        "example": []
    },
    "YUNDA": {
        "name": "yunda express",
        "tracking_length": None,
        "example": []
    },
    "VALEX": {
        "name": "발렉스",
        "tracking_length": None,
        "example": []
    },
    "KOKUSAI": {
        "name": "국제익스프레스",
        "tracking_length": None,
        "example": []
    },
    "XINPATEK": {
        "name": "윈핸드해운항공",
        "tracking_length": None,
        "example": []
    },
    "HEREWEGO": {
        "name": "탱고앤고",
        "tracking_length": None,
        "example": []
    },
    "WOONGJI": {
        "name": "웅지익스프레스",
        "tracking_length": None,
        "example": []
    },
    "PINGPONG": {
        "name": "핑퐁",
        "tracking_length": None,
        "example": []
    },
    "YDH": {
        "name": "YDH",
        "tracking_length": None,
        "example": []
    },
    "CARGOPLEASE": {
        "name": "화물부탁해",
        "tracking_length": None,
        "example": []
    },
    "LOGISPOT": {
        "name": "로지스팟",
        "tracking_length": None,
        "example": []
    },
    "FRESHMATES": {
        "name": "프레시메이트",
        "tracking_length": None,
        "example": []
    },
    "VROONG": {
        "name": "부릉",
        "tracking_length": None,
        "example": []
    },
    "NKLS": {
        "name": "NK로지솔루션",
        "tracking_length": None,
        "example": []
    },
    "DODOFLEX": {
        "name": "도도플렉스",
        "tracking_length": None,
        "example": []
    },
    "ETOMARS": {
        "name": "이투마스",
        "tracking_length": None,
        "example": []
    },
    "SHIPNERGY": {
        "name": "배송하기좋은날",
        "tracking_length": None,
        "example": []
    },
    "VENDORPIA": {
        "name": "벤더피아",
        "tracking_length": None,
        "example": []
    },
    "COSHIP": {
        "name": "캐나다쉬핑",
        "tracking_length": None,
        "example": []
    },
    "GDAKOREA": {
        "name": "지디에이코리아",
        "tracking_length": None,
        "example": []
    },
    "BABABA": {
        "name": "바바바로지스",
        "tracking_length": None,
        "example": []
    },
    "TEAMFRESH": {
        "name": "팀프레시",
        "tracking_length": None,
        "example": []
    },
    "HOME1004": {
        "name": "1004홈",
        "tracking_length": None,
        "example": []
    },
    "NAEUN": {
        "name": "나은물류",
        "tracking_length": None,
        "example": []
    },
    "ACCCARGO": {
        "name": "acccargo",
        "tracking_length": None,
        "example": []
    },
    "NTLPS": {
        "name": "엔티엘피스",
        "tracking_length": None,
        "example": []
    },
    "EKDP": {
        "name": "삼다수가정배송",
        "tracking_length": None,
        "example": []
    },
    "HOTSINGCARGO": {
        "name": "허싱카고코리아",
        "tracking_length": None,
        "example": []
    },
    "SINOEX": {
        "name": "SINOTRANS EXPRESS",
        "tracking_length": None,
        "example": []
    },
    "DRABBIT": {
        "name": "딜리래빗",
        "tracking_length": None,
        "example": []
    },
    "HOMEPICKTODAY": {
        "name": "홈픽오늘도착",
        "tracking_length": None,
        "example": []
    },
    "DAERIM": {
        "name": "대림통운",
        "tracking_length": None,
        "example": []
    },
    "LOGISPARTNER": {
        "name": "로지스파트너",
        "tracking_length": None,
        "example": []
    },
    "GOBOX": {
        "name": "고박스",
        "tracking_length": None,
        "example": []
    },
    "FASTBOX": {
        "name": "패스트박스",
        "tracking_length": None,
        "example": []
    },
    "PANSTAR": {
        "name": "팬스타국제특송",
        "tracking_length": None,
        "example": []
    },
    "ACTCORE": {
        "name": "에이씨티앤코아물류",
        "tracking_length": None,
        "example": []
    },
    "KJT": {
        "name": "케이제이티",
        "tracking_length": None,
        "example": []
    },
    "THEBAO": {
        "name": "더바오",
        "tracking_length": None,
        "example": ["B1CA0120220211000001"]  # 물류센터코드 2자리(고정: B1) + 사업부4자리(고정: CA01) + 출고일자8자리 + 출고번호6자리
    },
    "RUSH": {
        "name": "오늘회러쉬",
        "tracking_length": None,
        "example": []
    },
    "KT": {
        "name": "kt express",
        "tracking_length": None,
        "example": []
    },
    "IBP": {
        "name": "ibpcorp",
        "tracking_length": None,
        "example": []
    },
    "HY": {
        "name": "HY",
        "tracking_length": None,
        "example": []
    },
    "LOGISVALLEY": {
        "name": "로지스밸리",
        "tracking_length": [12],
        "example": []
    },
    "TODAY": {
        "name": "투데이",
        "tracking_length": None,
        "example": []
    },
    "ONEDAYLOGIS": {
        "name": "라스트마일시스템즈",
        "tracking_length": None,
        "example": []
    },
    "HKHOLDINGS": {
        "name": "에이치케이홀딩스",
        "tracking_length": None,
        "example": []
    },
    "JIKGUMOON": {
        "name": "직구문",
        "tracking_length": None,
        "example": []
    },
    "CUBEFLOW": {
        "name": "큐브플로우",
        "tracking_length": None,
        "example": []
    },
    "SHFLY": {
        "name": "성훈물류",
        "tracking_length": None,
        "example": []
    },
    "GBS": {
        "name": "지비에스",
        "tracking_length": None,
        "example": []
    },
    "BANPOOM": {
        "name": "반품구조대",
        "tracking_length": None,
        "example": []  # 한진택배와 동일
    },
    "GLOVIS": {
        "name": "현대글로비스",
        "tracking_length": None,
        "example": []
    },
    "ARGO": {
        "name": "아르고",
        "tracking_length": [16],
        "example": []  # 알파벳2자리 + 숫자14자리
    },
    "JMNP": {
        "name": "딜리박스",
        "tracking_length": None,
        "example": []
    },
    "SELC": {
        "name": "삼성로지텍",
        "tracking_length": None,
        "example": []
    },
    "MTINTER": {
        "name": "엠티인터네셔널",
        "tracking_length": None,
        "example": []
    },
    "GDSP": {
        "name": "골드스넵스",
        "tracking_length": None,
        "example": []
    },
    "TODAYPICKUP": {
        "name": "오늘의픽업",
        "tracking_length": None,
        "example": []
    },
    "YJSGLOBAL": {
        "name": "yjs글로벌",
        "tracking_length": None,
        "example": []
    },
    "DUXGLOBAL": {
        "name": "유로택배",
        "tracking_length": None,
        "example": []
    },
    "INTERLOGIS": {
        "name": "인터로지스",
        "tracking_length": None,
        "example": []
    },
    "WOOJIN": {
        "name": "우진인터로지스",
        "tracking_length": None,
        "example": []
    },
    "GHSPEED": {
        "name": "지에이치스피드",
        "tracking_length": None,
        "example": []
    },
    "WIDETECH": {
        "name": "와이드테크",
        "tracking_length": None,
        "example": []
    },
    "ECOHAI": {
        "name": "에코하이",
        "tracking_length": None,
        "example": []
    },
    "TONAMI": {
        "name": "토나미",
        "tracking_length": None,
        "example": []
    },
    "DAIICHI": {
        "name": "제1화물",
        "tracking_length": None,
        "example": []
    },
    "FUKUYAMA": {
        "name": "후쿠야마통운",
        "tracking_length": None,
        "example": []
    },
    "KURLYNEXTMILE": {
        "name": "컬리넥스트마일",
        "tracking_length": None,
        "example": []
    },
    "ARAMEX": {
        "name": "ARAMEX",
        "tracking_length": None,
        "example": []
    },
    "BISNZ": {
        "name": "BISNZ",
        "tracking_length": None,
        "example": []
    },
    "INNOS": {
        "name": "이노스",
        "tracking_length": None,
        "example": []
    },
    "SEORIM": {
        "name": "서림물류",
        "tracking_length": None,
        "example": []
    },
    "WEMOVE": {
        "name": "위무브",
        "tracking_length": None,
        "example": []
    },
    "POOLATHOME": {
        "name": "풀앳홈",
        "tracking_length": None,
        "example": []
    },
    "SPARKLE": {
        "name": "스파클직배송",
        "tracking_length": None,
        "example": []
    },
    "ICS": {
        "name": "ICS",
        "tracking_length": None,
        "example": []
    },
    "HANMI": {
        "name": "한미포스트",
        "tracking_length": None,
        "example": []
    },
    "CAINIAO": {
        "name": "CAINIAO",
        "tracking_length": None,
        "example": []
    },
    "HWATONG": {
        "name": "화통",
        "tracking_length": None,
        "example": []
    },
    "ESTLA": {
        "name": "이스트라",
        "tracking_length": None,
        "example": []
    },
    "IK": {
        "name": "IK물류",
        "tracking_length": None,
        "example": []
    },
    "PULMUONEWATER": {
        "name": "풀무원샘물",
        "tracking_length": None,
        "example": []
    },
    "TSG": {
        "name": "티에스지로지스",
        "tracking_length": None,
        "example": []
    },
    "OCS": {
        "name": "ocs코리아",
        "tracking_length": None,
        "example": []
    },
    "MDLOGIS": {
        "name": "모든로지스",
        "tracking_length": None,
        "example": []
    },
    "GCS": {
        "name": "지씨에스",
        "tracking_length": None,
        "example": []
    },
    "FTF": {
        "name": "물류대장LCS",
        "tracking_length": [12, 13],
        "example": []
    },
    "HUBNET": {
        "name": "Hubnet Logistics",
        "tracking_length": None,
        "example": []
    },
    "WINION_3P": {
        "name": "위니온로지스",
        "tracking_length": None,
        "example": []
    },
    "WOORIHB": {
        "name": "우리한방택배",
        "tracking_length": None,
        "example": []
    },
    "LETUS": {
        "name": "레터스",
        "tracking_length": None,
        "example": []
    },
    "JWTNL": {
        "name": "JWTNL",
        "tracking_length": None,
        "example": []
    },
    "JCLS": {
        "name": "JCLS",
        "tracking_length": None,
        "example": []
    },
    "GKGLOBAL": {
        "name": "지케이글로벌",
        "tracking_length": [11],
        "example": ["24112000002"]
    },
    "GONELO": {
        "name": "고넬로",
        "tracking_length": None,
        "example": []
    },
    "CASA": {
        "name": "신세계까사",
        "tracking_length": None,
        "example": []
    },
    "BRCH": {
        "name": "비알씨에이치",
        "tracking_length": [13],
        "example": []
    },
    "HLDE": {
        "name": "W7",
        "tracking_length": [12],
        "example": []
    },
    "MORNINGGLOBAL": {
        "name": "모닝글로벌",
        "tracking_length": None,
        "example": []
    }
}

# 폐업/합병된 택배사 (취소선 처리)
DISCONTINUED_COMPANIES = [
    "KOREX",  # 대한통운[합병]
    "HILOGIS",  # Hi택배
    "DNDN",  # 든든택배
    "KGBLS",  # KGB로지스
    "KGBPS",  # KGB택배
    "DONGBU",  # 드림택배
    "YELLOW",  # 옐로우캡
    "INNOGIS",  # GTX로지스
    "DADREAM",  # 다드림
    "IQS",  # 굿스포스트
    "SFEXPRESS",  # 순풍택배
    "LGE",  # LG전자
    "WINION",  # 위니온
    "WINION2"  # 위니온(에어컨)
]


def get_delivery_company(code: str) -> Optional[Dict[str, any]]:
    """택배사 코드로 정보 조회"""
    return DELIVERY_COMPANIES.get(code.upper())


def get_all_delivery_companies() -> Dict[str, Dict[str, any]]:
    """모든 택배사 정보 조회"""
    return DELIVERY_COMPANIES


def is_discontinued(code: str) -> bool:
    """폐업/합병된 택배사인지 확인"""
    return code.upper() in DISCONTINUED_COMPANIES


def get_active_delivery_companies() -> Dict[str, Dict[str, any]]:
    """활성화된 택배사만 조회 (폐업/합병 제외)"""
    return {
        code: info
        for code, info in DELIVERY_COMPANIES.items()
        if code not in DISCONTINUED_COMPANIES
    }
