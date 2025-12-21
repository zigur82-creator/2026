"""
API Gateway 라우팅 설정
"""
from typing import Dict, List, Optional
from dataclasses import dataclass


@dataclass
class RouteConfig:
    """라우트 설정"""
    path: str
    service: str
    methods: List[str]
    prefix: Optional[str] = None
    auth_required: bool = False
    rate_limit: Optional[int] = None


# 라우트 정의
ROUTES: Dict[str, RouteConfig] = {
    # 인증 관련
    "auth_signup": RouteConfig(
        path="/auth/signup",
        service="product",
        methods=["POST"],
        auth_required=False
    ),
    "auth_login": RouteConfig(
        path="/auth/login",
        service="product",
        methods=["POST"],
        auth_required=False
    ),
    "auth_refresh": RouteConfig(
        path="/auth/refresh",
        service="product",
        methods=["POST"],
        auth_required=False
    ),
    "auth_logout": RouteConfig(
        path="/auth/logout",
        service="product",
        methods=["POST"],
        auth_required=True
    ),
    "auth_permissions": RouteConfig(
        path="/api/auth/permissions",
        service="product",
        methods=["GET"],
        auth_required=True
    ),
    
    # 상품 관련
    "products_list": RouteConfig(
        path="/api/products",
        service="product",
        methods=["GET"],
        auth_required=False
    ),
    "products_detail": RouteConfig(
        path="/api/products/{product_id}",
        service="product",
        methods=["GET"],
        auth_required=False
    ),
    
    # 크롤링 관련
    "crawling_start": RouteConfig(
        path="/api/crawling/start",
        service="product",
        methods=["POST"],
        auth_required=True
    ),
    "crawling_save": RouteConfig(
        path="/api/crawling/save",
        service="product",
        methods=["POST"],
        auth_required=True
    ),
    "crawling_history": RouteConfig(
        path="/api/crawling/history",
        service="product",
        methods=["GET"],
        auth_required=True
    ),
    
    # 관리자 관련
    "admin_roles": RouteConfig(
        path="/api/admin/roles",
        service="product",
        methods=["GET", "POST"],
        auth_required=True
    ),
    "admin_users": RouteConfig(
        path="/api/admin/users",
        service="product",
        methods=["GET", "POST"],
        auth_required=True
    ),
    
    # 판매자 관련
    "sellers_dashboard": RouteConfig(
        path="/api/sellers/dashboard",
        service="product",
        methods=["GET"],
        auth_required=True
    ),
    "sellers_marketplace_settings": RouteConfig(
        path="/api/sellers/marketplace-settings",
        service="product",
        methods=["GET", "POST"],
        auth_required=True
    ),
    
    # 메타정보
    "meta_search_history": RouteConfig(
        path="/api/meta/search-history",
        service="product",
        methods=["GET", "POST", "DELETE"],
        auth_required=False
    ),
    
    # 카테고리 추천 히스토리
    "category_recommendation_history": RouteConfig(
        path="/api/meta/category-recommendation-history",
        service="product",
        methods=["GET", "POST", "DELETE"],
        auth_required=False
    ),
    
    # 스케줄러
    "schedulers": RouteConfig(
        path="/api/schedulers",
        service="product",
        methods=["GET", "POST"],
        auth_required=True
    ),
    
    # 시스템
    "system_logs": RouteConfig(
        path="/api/system/logs",
        service="product",
        methods=["GET"],
        auth_required=True
    ),
    
    # 구독
    "subscription_plans": RouteConfig(
        path="/api/subscription-plans",
        service="product",
        methods=["GET", "POST"],
        auth_required=False
    ),
    
    # 결제
    "payments": RouteConfig(
        path="/api/payments",
        service="product",
        methods=["GET", "POST"],
        auth_required=True
    ),
}


def get_route_config(path: str, method: str) -> Optional[RouteConfig]:
    """경로와 메서드로 라우트 설정 조회"""
    for route_config in ROUTES.values():
        # 간단한 매칭 (실제로는 더 정교한 패턴 매칭 필요)
        if route_config.path.split("{")[0] in path and method in route_config.methods:
            return route_config
    return None


def get_service_routes(service: str) -> List[RouteConfig]:
    """서비스별 라우트 조회"""
    return [route for route in ROUTES.values() if route.service == service]

