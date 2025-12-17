"""
쿠팡 상품등록 프로세스 테스트 스크립트

1. 카테고리 파악 (카테고리 매칭 API)
2. 카테고리별로 필요한 정보 (상품고시 API)
3. 정보 입력 (상품등록 API)
"""
import os
import sys
import asyncio
import json
from pathlib import Path
from datetime import datetime, timedelta
from decimal import Decimal

# 프로젝트 루트 경로 추가
ROOT_DIR = Path(__file__).parent.absolute()
sys.path.insert(0, str(ROOT_DIR))
sys.path.insert(0, str(ROOT_DIR / "backend" / "services" / "marketplace_service"))
sys.path.insert(0, str(ROOT_DIR / "backend" / "services" / "product_service"))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from backend.services.product_service.models import CrawledProduct
from backend.services.marketplace_service.services.coupang_service import CoupangService
from backend.services.marketplace_service.models.coupang_models import (
    CreateProductRequest,
    ProductItem,
    ProductImage,
    ProductNotice,
    ProductAttribute,
    ProductContent,
    ContentDetail,
    CategoryRecommendationRequest,
    DeliveryMethod,
    DeliveryChargeType,
    UnionDeliveryType,
    AdultOnly,
    TaxType,
    OfferCondition,
    ImageType,
    ContentsType
)
from backend.shared.common.config import Config


def get_db_session():
    """데이터베이스 세션 생성"""
    engine = create_engine(Config.DATABASE_URL)
    Session = sessionmaker(bind=engine)
    return Session()


async def test_category_recommendation(product: CrawledProduct, service: CoupangService):
    """1단계: 카테고리 추천 테스트"""
    print("\n" + "="*80)
    print("1단계: 카테고리 추천")
    print("="*80)
    print(f"상품명: {product.ProductName}")
    print(f"카테고리: {product.Category}")
    print(f"원산지: {product.Origin}")
    
    # 카테고리 추천 요청
    request = CategoryRecommendationRequest(
        productName=product.ProductName,
        productDescription=product.ProductInfo or "",
        brand=None  # 크롤링 데이터에서 브랜드 추출 필요
    )
    
    try:
        result = await service.recommend_category(request)
        print(f"\n✅ 카테고리 추천 성공!")
        print(f"응답 코드: {result.code}")
        print(f"메시지: {result.message}")
        
        if result.data:
            category_id = result.data.get("predictedCategoryId")
            category_name = result.data.get("predictedCategoryName")
            print(f"추천 카테고리 ID: {category_id}")
            print(f"추천 카테고리명: {category_name}")
            return category_id, category_name
        
        return None, None
    except Exception as e:
        print(f"❌ 카테고리 추천 실패: {str(e)}")
        return None, None


async def test_category_metadata(category_id: int, service: CoupangService):
    """2단계: 카테고리 메타정보 조회 (필수 정보 확인)"""
    print("\n" + "="*80)
    print("2단계: 카테고리 메타정보 조회")
    print("="*80)
    
    if not category_id:
        print("⚠️ 카테고리 ID가 없어서 메타정보를 조회할 수 없습니다.")
        return None
    
    try:
        result = await service.get_category_metadata(category_id)
        print(f"\n✅ 카테고리 메타정보 조회 성공!")
        print(f"메타정보:")
        print(json.dumps(result, indent=2, ensure_ascii=False))
        
        # 필수 필드 확인
        if isinstance(result, dict):
            required_fields = result.get("requiredFields", [])
            optional_fields = result.get("optionalFields", [])
            
            print(f"\n필수 필드: {len(required_fields)}개")
            for field in required_fields[:10]:  # 처음 10개만 출력
                print(f"  - {field}")
            
            print(f"\n선택 필드: {len(optional_fields)}개")
            for field in optional_fields[:10]:  # 처음 10개만 출력
                print(f"  - {field}")
        
        return result
    except Exception as e:
        print(f"❌ 카테고리 메타정보 조회 실패: {str(e)}")
        return None


def parse_image_urls(image_urls_str: str) -> list:
    """이미지 URL 문자열을 리스트로 변환"""
    if not image_urls_str:
        return []
    
    try:
        # JSON 형식인 경우
        if image_urls_str.strip().startswith('['):
            return json.loads(image_urls_str)
        # 쉼표로 구분된 경우
        elif ',' in image_urls_str:
            return [url.strip() for url in image_urls_str.split(',') if url.strip()]
        # 단일 URL
        else:
            return [image_urls_str.strip()] if image_urls_str.strip() else []
    except:
        return [image_urls_str] if image_urls_str else []


def parse_option_info(option_info_str: str) -> dict:
    """옵션 정보 파싱"""
    if not option_info_str:
        return {}
    
    try:
        if option_info_str.strip().startswith('{'):
            return json.loads(option_info_str)
        return {}
    except:
        return {}


async def test_create_product(
    product: CrawledProduct,
    category_id: int,
    service: CoupangService,
    vendor_id: str = None,
    vendor_user_id: str = None
):
    """3단계: 상품등록 API 테스트"""
    print("\n" + "="*80)
    print("3단계: 상품등록 API 테스트")
    print("="*80)
    
    if not category_id:
        print("⚠️ 카테고리 ID가 없어서 상품등록을 진행할 수 없습니다.")
        return None
    
    # 환경변수에서 기본값 가져오기
    vendor_id = vendor_id or os.getenv("COUPANG_VENDOR_ID", "A00012345")
    vendor_user_id = vendor_user_id or os.getenv("COUPANG_VENDOR_USER_ID", "user001")
    
    # 이미지 URL 파싱
    image_urls = parse_image_urls(product.ImageUrls or product.ProductImageUrl or "")
    
    # 가격 처리
    price = float(product.Price) if product.Price else 0
    sale_price = int(price)
    original_price = int(price * 1.3)  # 원가는 판매가의 130%로 설정
    
    # 판매 기간 설정
    sale_started_at = datetime.now().strftime("%Y-%m-%dT00:00:00")
    sale_ended_at = (datetime.now() + timedelta(days=365*10)).strftime("%Y-%m-%dT23:59:59")
    
    # 상품명에서 브랜드 추출 시도 (간단한 로직)
    brand = "기본브랜드"  # 실제로는 상품명에서 추출하거나 별도 필드 사용
    if product.ProductName:
        # 상품명이 "브랜드명 상품명" 형식인 경우 추출
        parts = product.ProductName.split()
        if len(parts) > 1:
            brand = parts[0]
    
    # 아이템 생성
    items = []
    item = ProductItem(
        itemName=product.ProductName[:100] if len(product.ProductName) > 100 else product.ProductName,
        originalPrice=original_price,
        salePrice=sale_price,
        maximumBuyCount="100",
        outboundShippingTimeDay="1",
        externalVendorSku=f"SKU_{product.Id}",
        barcode="",
        emptyBarcode=True,
        emptyBarcodeReason="상품확인불가_바코드없음사유",
        modelNo=None,
        adultOnly=AdultOnly.EVERYONE,
        taxType=TaxType.TAX,
        offerCondition=OfferCondition.NEW,
        images=[
            ProductImage(
                imageOrder=i,
                imageType=ImageType.REPRESENTATION if i == 0 else ImageType.DETAIL,
                vendorPath=url
            )
            for i, url in enumerate(image_urls[:10])  # 최대 10개 이미지
        ] if image_urls else [
            ProductImage(
                imageOrder=0,
                imageType=ImageType.REPRESENTATION,
                vendorPath=product.ProductImageUrl or "http://example.com/default.jpg"
            )
        ],
        searchTags=[product.ProductName[:20]] if product.ProductName else [],
        contents=[
            ProductContent(
                contentsType=ContentsType.TEXT,
                contentDetails=[
                    ContentDetail(
                        content=product.ProductInfo or "<div>상품 상세 정보</div>",
                        detailType="TEXT"
                    )
                ]
            )
        ] if product.ProductInfo else []
    )
    items.append(item)
    
    # 상품 생성 요청
    product_request = CreateProductRequest(
        displayCategoryCode=category_id,
        sellerProductName=f"test_{product.Id}_{product.ProductName[:50]}",
        vendorId=vendor_id,
        saleStartedAt=sale_started_at,
        saleEndedAt=sale_ended_at,
        displayProductName=product.ProductName[:200],
        brand=brand,
        generalProductName=product.ProductName[:100],
        productGroup=product.Category or "기타",
        deliveryMethod=DeliveryMethod.SEQUENCIAL,
        deliveryCompanyCode="KGB",
        deliveryChargeType=DeliveryChargeType.FREE,
        deliveryCharge=0,
        freeShipOverAmount=0,
        deliveryChargeOnReturn=2500,
        remoteAreaDeliverable="N",
        unionDeliveryType=UnionDeliveryType.UNION_DELIVERY,
        returnCenterCode="1000274592",  # 실제 반품지 코드로 변경 필요
        returnChargeName="반품지_1",
        companyContactNumber="02-1234-5678",
        returnZipCode="135-090",
        returnAddress="서울특별시강남구삼성동",
        returnAddressDetail="테스트주소지",
        returnCharge=2500,
        returnChargeVendor="N",
        afterServiceInformation="A/S 안내 1234-1234",
        afterServiceContactNumber="1234-1234",
        outboundShippingPlaceCode="74010",  # 실제 출고지 코드로 변경 필요
        vendorUserId=vendor_user_id,
        requested=False,
        items=items
    )
    
    print(f"\n상품등록 요청 정보:")
    print(f"  - 카테고리 ID: {category_id}")
    print(f"  - 상품명: {product.ProductName}")
    print(f"  - 판매가: {sale_price:,}원")
    print(f"  - 원가: {original_price:,}원")
    print(f"  - 이미지 개수: {len(image_urls)}")
    print(f"  - 아이템 개수: {len(items)}")
    
    try:
        result = await service.create_product(product_request)
        print(f"\n✅ 상품등록 성공!")
        print(f"응답 코드: {result.code}")
        print(f"메시지: {result.message}")
        if result.data:
            print(f"응답 데이터:")
            print(json.dumps(result.data, indent=2, ensure_ascii=False))
        return result
    except Exception as e:
        print(f"❌ 상품등록 실패: {str(e)}")
        import traceback
        traceback.print_exc()
        return None


async def main():
    """메인 테스트 함수"""
    print("="*80)
    print("쿠팡 상품등록 프로세스 테스트")
    print("="*80)
    
    # 쿠팡 API 키 확인
    access_key = os.getenv("COUPANG_ACCESS_KEY")
    secret_key = os.getenv("COUPANG_SECRET_KEY")
    
    if not access_key or not secret_key:
        print("\n⚠️ 쿠팡 API 키가 설정되지 않았습니다.")
        print("환경변수를 설정하세요:")
        print("  export COUPANG_ACCESS_KEY=your_access_key")
        print("  export COUPANG_SECRET_KEY=your_secret_key")
        print("  export COUPANG_VENDOR_ID=your_vendor_id (선택)")
        print("  export COUPANG_VENDOR_USER_ID=your_user_id (선택)")
        return
    
    # 데이터베이스에서 상품 조회
    db = get_db_session()
    try:
        # 최근 크롤링된 상품 1개 조회
        product = db.query(CrawledProduct).order_by(CrawledProduct.CrawledAt.desc()).first()
        
        if not product:
            print("\n❌ 크롤링된 상품이 없습니다.")
            return
        
        print(f"\n테스트 상품 정보:")
        print(f"  - ID: {product.Id}")
        print(f"  - 상품명: {product.ProductName}")
        print(f"  - 가격: {product.Price:,}원")
        print(f"  - 카테고리: {product.Category}")
        print(f"  - 크롤링일: {product.CrawledAt}")
        
        # 쿠팡 서비스 초기화
        service = CoupangService(
            access_key=access_key,
            secret_key=secret_key,
            vendor_id=os.getenv("COUPANG_VENDOR_ID")
        )
        
        # 1단계: 카테고리 추천
        category_id, category_name = await test_category_recommendation(product, service)
        
        # 2단계: 카테고리 메타정보 조회
        metadata = await test_category_metadata(category_id, service)
        
        # 3단계: 상품등록 (실제 등록은 주석 처리, 테스트만)
        print("\n" + "="*80)
        print("⚠️ 실제 상품등록은 주석 처리되어 있습니다.")
        print("실제 등록을 원하시면 test_create_product 함수 호출을 활성화하세요.")
        print("="*80)
        
            # 실제 등록을 원할 경우 아래 주석 해제
        # 주의: 실제 상품등록은 쿠팡에 상품이 등록되므로 신중하게 진행하세요!
        # result = await test_create_product(product, category_id, service)
        
        print("\n" + "="*80)
        print("테스트 완료!")
        print("="*80)
        
    except Exception as e:
        print(f"\n❌ 오류 발생: {str(e)}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()


if __name__ == "__main__":
    asyncio.run(main())

