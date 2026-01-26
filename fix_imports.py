#!/usr/bin/env python3
"""
Import 경로 수정 스크립트
"""
import re
from pathlib import Path
from typing import Dict, Tuple

FRONTEND_SRC = Path("frontend/src")

# 경로 매핑 규칙: (패턴, 교체 규칙)
# 교체 규칙은 함수로 정의
REPLACEMENTS = []

def fix_imports_in_file(file_path: Path):
    """파일의 import 경로를 수정"""
    try:
        content = file_path.read_text(encoding='utf-8')
        original_content = content
        
        # 상대 경로를 절대 경로로 변환하는 함수
        def get_new_path(match: re.Match, base_file: Path) -> str:
            """상대 경로를 새로운 경로로 변환"""
            full_match = match.group(0)
            import_type = match.group(1)  # from 또는 import
            quote = match.group(2)  # ' 또는 "
            old_path = match.group(3)
            
            # 절대 경로 (./로 시작)는 그대로 유지하거나 수정
            if old_path.startswith('./'):
                rel_path = old_path[2:]
            elif old_path.startswith('../'):
                # 상대 경로 계산
                depth = old_path.count('../')
                rel_path = '/'.join(old_path.split('/')[depth:])
                # base_file에서 depth만큼 올라간 위치 계산
                base_dir = base_file.parent
                for _ in range(depth):
                    base_dir = base_dir.parent
                # base_dir에서 src까지의 상대 경로 계산
                try:
                    rel_to_src = base_dir.relative_to(FRONTEND_SRC)
                    if str(rel_to_src) != '.':
                        # 복잡한 경우는 수동 처리 필요
                        pass
                except:
                    pass
            else:
                return full_match
            
            # 새로운 경로 매핑
            new_path_map = {
                # API 경로
                'api/auth': 'domains/auth/api/auth',
                'api/user': 'domains/auth/api/user',
                'api/role': 'domains/auth/api/role',
                'api/permission': 'domains/auth/api/permission',
                'api/menu': 'domains/auth/api/menu',
                'api/marketplace': 'domains/marketplace/api/marketplace',
                'api/marketplaceSetting': 'domains/marketplace/api/marketplaceSetting',
                'api/storeProductRegistration': 'domains/marketplace/api/storeProductRegistration',
                'api/metaSearchHistory': 'domains/marketplace/api/metaSearchHistory',
                'api/product': 'domains/product/api/product',
                'api/crawling': 'domains/product/api/crawling',
                'api/crawlingSite': 'domains/product/api/crawlingSite',
                'api/scheduler': 'domains/product/api/scheduler',
                'api/seller': 'domains/seller/api/seller',
                'api/payment': 'domains/payment/api/payment',
                'api/subscriptionPlan': 'domains/payment/api/subscriptionPlan',
                'api/client': 'shared/api/client',
                # 컴포넌트 경로
                'components/Login': 'domains/auth/components/Login',
                'components/Signup': 'domains/auth/components/Signup',
                'components/UserList': 'domains/auth/components/UserList',
                'components/RoleList': 'domains/auth/components/RoleList',
                'components/RoleDetail': 'domains/auth/components/RoleDetail',
                'components/RoleMemberDetail': 'domains/auth/components/RoleMemberDetail',
                'components/RoleMenuDetail': 'domains/auth/components/RoleMenuDetail',
                'components/MenuList': 'domains/auth/components/MenuList',
                'components/MarketplaceList': 'domains/marketplace/components/MarketplaceList',
                'components/MarketplaceSettingList': 'domains/marketplace/components/MarketplaceSettingList',
                'components/StoreProductRegistration': 'domains/marketplace/components/StoreProductRegistration',
                'components/ApiTestPage': 'domains/marketplace/components/ApiTestPage',
                'components/ApiDetailModal': 'domains/marketplace/components/ApiDetailModal',
                'components/MetaDetailModal': 'domains/marketplace/components/MetaDetailModal',
                'components/ShippingPlaceDetailModal': 'domains/marketplace/components/ShippingPlaceDetailModal',
                'components/ProductList': 'domains/product/components/ProductList',
                'components/CrawlingManager': 'domains/product/components/CrawlingManager',
                'components/CrawlingHistory': 'domains/product/components/CrawlingHistory',
                'components/CrawlingSiteList': 'domains/product/components/CrawlingSiteList',
                'components/SchedulerList': 'domains/product/components/SchedulerList',
                'components/SchedulerAddModal': 'domains/product/components/SchedulerAddModal',
                'components/SellerDashboard': 'domains/seller/components/SellerDashboard',
                'components/PaymentList': 'domains/payment/components/PaymentList',
                'components/SubscriptionPlanList': 'domains/payment/components/SubscriptionPlanList',
                'components/SystemLog': 'domains/system/components/SystemLog',
                'components/ProtectedRoute': 'shared/components/ProtectedRoute',
                'components/base': 'shared/components/base',
                'components/layout': 'shared/components/layout',
                # hooks
                'hooks/usePagePermission': 'domains/auth/hooks/usePagePermission',
                'hooks/useUserPermissions': 'domains/auth/hooks/useUserPermissions',
                # utils
                'utils/coupang': 'shared/utils/coupang',
                'utils/deliveryCompany': 'shared/utils/deliveryCompany',
            }
            
            # 직접 매칭
            if rel_path in new_path_map:
                new_path = new_path_map[rel_path]
                # 상대 경로 계산
                try:
                    from_path = base_file.parent
                    to_path = FRONTEND_SRC / new_path
                    new_rel_path = Path(new_path).relative_to(from_path.relative_to(FRONTEND_SRC))
                    # Windows 경로 구분자 처리
                    new_rel_str = str(new_rel_path).replace('\\', '/')
                    if not new_rel_str.startswith('.'):
                        new_rel_str = './' + new_rel_str
                    return f"{import_type} {quote}{new_rel_str}{quote}"
                except:
                    # 실패하면 절대 경로 사용
                    new_rel_str = './' + new_path.replace('\\', '/')
                    return f"{import_type} {quote}{new_rel_str}{quote}"
            
            return full_match
        
        # 패턴 매칭 및 교체 (더 정확한 패턴 사용)
        patterns = [
            # from './xxx' 또는 from '../xxx'
            (r"(from\s+)(['\"])(\.\.?/[^'\"]+)(['\"])", True),
            # import xxx from './xxx'
            (r"(import\s+[^'\"\s]+\s+from\s+)(['\"])(\.\.?/[^'\"]+)(['\"])", True),
        ]
        
        # 단순한 문자열 치환 방식 사용
        replacements = {
            # API
            "'../api/auth'": "'../api/auth'",  # 같은 도메인 내에서는 유지
            "'../../api/auth'": "'../../api/auth'",
            "'../../../api/auth'": "'../../../api/auth'",
            "'../api/user'": "'../api/user'",
            "'../../api/user'": "'../../api/user'",
            "'../api/role'": "'../api/role'",
            "'../../api/role'": "'../../api/role'",
            "'../api/permission'": "'../api/permission'",
            "'../../api/permission'": "'../../api/permission'",
            "'../api/menu'": "'../api/menu'",
            "'../../api/menu'": "'../../api/menu'",
            # client는 shared
            "'../api/client'": "'../../shared/api/client'",
            "'../../api/client'": "'../../../shared/api/client'",
            "'../../../api/client'": "'../../../../shared/api/client'",
            "'./api/client'": "'../../shared/api/client'",
            # hooks
            "'../hooks/usePagePermission'": "'../hooks/usePagePermission'",
            "'../../hooks/usePagePermission'": "'../../hooks/usePagePermission'",
            # components/base -> shared/components/base
            "'../components/base'": "'../../shared/components/base'",
            "'../../components/base'": "'../../../shared/components/base'",
            "'../../../components/base'": "'../../../../shared/components/base'",
            # components/layout -> shared/components/layout
            "'../components/layout'": "'../../shared/components/layout'",
            "'../../components/layout'": "'../../../shared/components/layout'",
            # ProtectedRoute
            "'../components/ProtectedRoute'": "'../../shared/components/ProtectedRoute'",
            "'../../components/ProtectedRoute'": "'../../../shared/components/ProtectedRoute'",
            # utils
            "'../utils/coupang'": "'../../shared/utils/coupang'",
            "'../../utils/coupang'": "'../../../shared/utils/coupang'",
            "'../utils/deliveryCompany'": "'../../shared/utils/deliveryCompany'",
            "'../../utils/deliveryCompany'": "'../../../shared/utils/deliveryCompany'",
        }
        
        # 파일 위치에 따라 다른 규칙 적용
        file_rel = file_path.relative_to(FRONTEND_SRC)
        file_depth = len(file_rel.parts) - 1
        
        # 더 정확한 패턴 매칭을 위해 파일별 처리
        return content  # 일단 원본 반환 (수동 수정 필요)
        
    except Exception as e:
        print(f"Error processing {file_path}: {e}")
        return None

# 이 스크립트는 참고용이며, 실제로는 각 파일을 개별적으로 수정하는 것이 더 안전합니다.
print("This script provides reference for manual updates.")
print("Each file should be updated individually based on its location.")







