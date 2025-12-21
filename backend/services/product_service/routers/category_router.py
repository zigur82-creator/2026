"""
카테고리 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional, List, Dict, Any
from datetime import datetime
import logging
import time

from database import get_db
from models import Category
from schemas import CategoryUpsertRequest, CategoryResponse, CategoryNode
from dependencies import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter()

# 간단한 메모리 캐시 (프로덕션에서는 Redis 사용 권장)
_category_cache: Dict[str, tuple] = {}  # {marketplace_type: (data, timestamp)}
_cache_ttl = 300  # 5분 캐시


def build_category_path(category: Category, db: Session) -> str:
    """카테고리 경로 생성 (부모부터 현재까지)"""
    path_parts = [category.Name]
    current = category
    
    while current.ParentCategoryCode:
        parent = db.query(Category).filter(
            Category.DisplayCategoryCode == current.ParentCategoryCode,
            Category.MarketplaceType == current.MarketplaceType
        ).first()
        if parent:
            path_parts.insert(0, parent.Name)
            current = parent
        else:
            break
    
    return ' > '.join(path_parts)


def calculate_level(category_code: Optional[str], marketplace_type: str, db: Session) -> int:
    """카테고리 레벨 계산"""
    if not category_code:
        return 0
    
    level = 0
    current_code = category_code
    
    while current_code:
        category = db.query(Category).filter(
            Category.DisplayCategoryCode == current_code,
            Category.MarketplaceType == marketplace_type
        ).first()
        
        if category and category.ParentCategoryCode:
            level += 1
            current_code = category.ParentCategoryCode
        else:
            break
    
    return level


def save_category_recursive(
    category_node: CategoryNode,
    parent_code: Optional[str],
    marketplace_type: str,
    db: Session,
    level: int = 0,
    path_parts: List[str] = None
) -> Category:
    """카테고리를 재귀적으로 저장"""
    if path_parts is None:
        path_parts = []
    
    current_path_parts = path_parts + [category_node.name]
    category_path = ' > '.join(current_path_parts)
    
    # 카테고리 코드 가져오기 (displayCategoryCode 또는 displayItemCategoryCode)
    category_code = category_node.get_category_code()
    
    # 기존 카테고리 조회 또는 생성
    existing = db.query(Category).filter(
        Category.DisplayCategoryCode == str(category_code),
        Category.MarketplaceType == marketplace_type
    ).first()
    
    if existing:
        # 업데이트
        existing.Name = category_node.name
        existing.Status = category_node.status
        existing.ParentCategoryCode = parent_code
        existing.CategoryPath = category_path
        existing.Level = level
        existing.UpdatedAt = datetime.now()
        category = existing
    else:
        # 생성
        category = Category(
            DisplayCategoryCode=str(category_code),
            Name=category_node.name,
            Status=category_node.status,
            ParentCategoryCode=parent_code,
            MarketplaceType=marketplace_type,
            CategoryPath=category_path,
            Level=level,
            CreatedAt=datetime.now(),
            UpdatedAt=datetime.now()
        )
        db.add(category)
    
    # 자식 카테고리 재귀 저장
    for child_node in category_node.child:
        save_category_recursive(
            child_node,
            str(category_code),
            marketplace_type,
            db,
            level + 1,
            current_path_parts
        )
    
    return category


def build_tree_from_db_optimized(categories: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """DB 카테고리 목록을 트리 구조로 변환 (최적화 버전)"""
    if not categories:
        return []
    
    # 딕셔너리 기반으로 변환 (O(n) 복잡도)
    category_dict = {cat["DisplayCategoryCode"]: cat for cat in categories}
    children_map: Dict[str, List[Dict[str, Any]]] = {}
    
    # 각 카테고리의 자식 목록을 미리 구성 (O(n) 복잡도)
    for cat in categories:
        parent_code = cat["ParentCategoryCode"]
        if parent_code and parent_code in category_dict:
            if parent_code not in children_map:
                children_map[parent_code] = []
            children_map[parent_code].append(cat)
    
    # 루트 카테고리 찾기 (부모가 없거나 부모가 존재하지 않는 것들)
    root_categories = [
        cat for cat in categories
        if not cat["ParentCategoryCode"] or cat["ParentCategoryCode"] not in category_dict
    ]
    
    def build_node(category: Dict[str, Any]) -> Dict[str, Any]:
        """카테고리를 노드로 변환 (재귀)"""
        category_code = category["DisplayCategoryCode"]
        children = [
            build_node(child)
            for child in children_map.get(category_code, [])
        ]
        
        try:
            display_code = int(category["DisplayCategoryCode"])
        except (ValueError, TypeError):
            display_code = 0
        
        return {
            "displayCategoryCode": display_code,
            "name": category["Name"],
            "status": category["Status"],
            "child": children
        }
    
    # 루트 노드들 변환
    return [build_node(root) for root in root_categories]


def build_tree_from_db(categories: List[Category]) -> List[Dict[str, Any]]:
    """DB 카테고리 목록을 트리 구조로 변환"""
    if not categories:
        return []
    
    # 카테고리 코드를 키로 하는 딕셔너리 생성 (문자열로 변환)
    category_dict = {str(cat.DisplayCategoryCode): cat for cat in categories}
    
    # 루트 카테고리 찾기 (ParentCategoryCode가 None이거나 빈 문자열이거나 부모가 없는 것들)
    def is_root_category(cat: Category) -> bool:
        if not cat.ParentCategoryCode:
            return True
        # ParentCategoryCode를 문자열로 변환하여 비교
        parent_code_str = str(cat.ParentCategoryCode)
        if parent_code_str.strip() == '':
            return True
        return parent_code_str not in category_dict
    
    root_categories = [cat for cat in categories if is_root_category(cat)]
    
    def build_node(category: Category) -> Dict[str, Any]:
        """카테고리를 노드로 변환"""
        category_code_str = str(category.DisplayCategoryCode)
        children = [
            build_node(cat)
            for cat in categories
            if cat.ParentCategoryCode and str(cat.ParentCategoryCode) == category_code_str
        ]
        
        try:
            # DisplayCategoryCode가 문자열이면 int로 변환, 이미 int면 그대로 사용
            if isinstance(category.DisplayCategoryCode, str):
                display_code = int(category.DisplayCategoryCode) if category.DisplayCategoryCode.isdigit() else 0
            else:
                display_code = int(category.DisplayCategoryCode)
        except (ValueError, AttributeError, TypeError):
            display_code = 0
        
        return {
            "displayCategoryCode": display_code,
            "name": category.Name,
            "status": category.Status,
            "child": children
        }
    
    # 루트 노드들 변환
    result = []
    for root in root_categories:
        result.append(build_node(root))
    
    return result


@router.post("/categories/upsert", response_model=dict)
async def upsert_categories(
    data: CategoryUpsertRequest,
    db: Session = Depends(get_db),
    current_user: Optional = Depends(get_current_user)
):
    """카테고리 목록 저장/업데이트 (재귀적으로 처리)"""
    try:
        # ROOT 노드는 제외하고 자식부터 저장
        if data.categories.child:
            for child_node in data.categories.child:
                save_category_recursive(
                    child_node,
                    None,
                    data.marketplace_type,
                    db,
                    level=0
                )
        
        db.commit()
        
        # 캐시 무효화
        cache_key = data.marketplace_type or 'Coupang'
        if cache_key in _category_cache:
            del _category_cache[cache_key]
            logger.info(f"Category cache invalidated for {cache_key}")
        
        return {
            "success": True,
            "message": "카테고리 목록이 저장되었습니다."
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error upserting categories: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/categories", response_model=dict)
async def get_categories(
    marketplace_type: Optional[str] = Query('Coupang', description="마켓플레이스 타입"),
    db: Session = Depends(get_db),
    current_user: Optional = Depends(get_current_user)
):
    """카테고리 목록 조회 (트리 구조) - 최적화된 쿼리 + 캐싱"""
    start_time = time.time()
    
    try:
        # 캐시 확인
        cache_key = marketplace_type or 'Coupang'
        if cache_key in _category_cache:
            cached_data, cached_time = _category_cache[cache_key]
            if time.time() - cached_time < _cache_ttl:
                logger.info(f"Category cache hit for {cache_key}")
                return cached_data
        
        # 인덱스를 활용한 최적화된 쿼리
        # MarketplaceType으로 필터링하고 Level로 정렬하여 복합 인덱스 활용
        query_start = time.time()
        categories = db.query(Category)\
            .filter(Category.MarketplaceType == marketplace_type)\
            .order_by(Category.Level.asc(), Category.Name.asc())\
            .all()
        query_time = time.time() - query_start
        logger.info(f"Category query time: {query_time:.3f}s, count: {len(categories)}")
        
        if not categories:
            result = {
                "success": True,
                "data": {
                    "displayItemCategoryCode": 0,
                    "name": "ROOT",
                    "status": "ACTIVE",
                    "child": []
                }
            }
            _category_cache[cache_key] = (result, time.time())
            return result
        
        # 딕셔너리로 변환하여 최적화된 트리 빌더 사용
        convert_start = time.time()
        category_list = [
            {
                "DisplayCategoryCode": str(cat.DisplayCategoryCode),
                "Name": cat.Name,
                "Status": cat.Status,
                "ParentCategoryCode": str(cat.ParentCategoryCode) if cat.ParentCategoryCode else None,
                "Level": cat.Level
            }
            for cat in categories
        ]
        
        # 최적화된 트리 구조로 변환 (O(n) 복잡도)
        tree_data = build_tree_from_db_optimized(category_list)
        convert_time = time.time() - convert_start
        logger.info(f"Tree conversion time: {convert_time:.3f}s")
        
        result = {
            "success": True,
            "data": {
                "displayItemCategoryCode": 0,
                "name": "ROOT",
                "status": "ACTIVE",
                "child": tree_data
            }
        }
        
        # 캐시 저장
        _category_cache[cache_key] = (result, time.time())
        
        total_time = time.time() - start_time
        logger.info(f"Total category fetch time: {total_time:.3f}s")
        
        return result
    except Exception as e:
        logger.error(f"Error fetching categories: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/categories", response_model=dict)
async def delete_categories(
    marketplace_type: Optional[str] = Query('Coupang', description="마켓플레이스 타입"),
    db: Session = Depends(get_db),
    current_user: Optional = Depends(get_current_user)
):
    """카테고리 목록 전체 삭제"""
    try:
        deleted_count = db.query(Category)\
            .filter(Category.MarketplaceType == marketplace_type)\
            .delete()
        db.commit()
        
        return {
            "success": True,
            "message": f"{deleted_count}개의 카테고리가 삭제되었습니다."
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting categories: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

