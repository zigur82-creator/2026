#!/usr/bin/env python3
"""
프로젝트 구조 리팩토링: 도메인별로 파일 이동
"""
import os
import shutil
from pathlib import Path

BASE_DIR = Path(__file__).parent
FRONTEND_SRC = BASE_DIR / "frontend" / "src"

# 파일 이동 매핑
MOVE_MAP = {
    # Auth 도메인
    "components/Login.tsx": "domains/auth/components/Login.tsx",
    "components/Login.css": "domains/auth/components/Login.css",
    "components/Signup.tsx": "domains/auth/components/Signup.tsx",
    "components/Signup.css": "domains/auth/components/Signup.css",
    "components/UserList.tsx": "domains/auth/components/UserList.tsx",
    "components/RoleList.tsx": "domains/auth/components/RoleList.tsx",
    "components/RoleList.css": "domains/auth/components/RoleList.css",
    "components/RoleDetail.tsx": "domains/auth/components/RoleDetail.tsx",
    "components/RoleMemberDetail.tsx": "domains/auth/components/RoleMemberDetail.tsx",
    "components/RoleMenuDetail.tsx": "domains/auth/components/RoleMenuDetail.tsx",
    "components/MenuList.tsx": "domains/auth/components/MenuList.tsx",
    "api/auth.ts": "domains/auth/api/auth.ts",
    "api/user.ts": "domains/auth/api/user.ts",
    "api/role.ts": "domains/auth/api/role.ts",
    "api/permission.ts": "domains/auth/api/permission.ts",
    "api/menu.ts": "domains/auth/api/menu.ts",
    "hooks/usePagePermission.ts": "domains/auth/hooks/usePagePermission.ts",
    "hooks/useUserPermissions.ts": "domains/auth/hooks/useUserPermissions.ts",
    
    # Marketplace 도메인
    "components/MarketplaceList.tsx": "domains/marketplace/components/MarketplaceList.tsx",
    "components/MarketplaceSettingList.tsx": "domains/marketplace/components/MarketplaceSettingList.tsx",
    "components/MarketplaceSettingList.css": "domains/marketplace/components/MarketplaceSettingList.css",
    "components/StoreProductRegistration.tsx": "domains/marketplace/components/StoreProductRegistration.tsx",
    "components/StoreProductRegistration.css": "domains/marketplace/components/StoreProductRegistration.css",
    "components/ApiTestPage.tsx": "domains/marketplace/components/ApiTestPage.tsx",
    "components/ApiTestPage.css": "domains/marketplace/components/ApiTestPage.css",
    "components/ApiTestPageStoreMode": "domains/marketplace/components/ApiTestPageStoreMode",
    "components/ApiDetailModal.tsx": "domains/marketplace/components/ApiDetailModal.tsx",
    "components/MetaDetailModal.tsx": "domains/marketplace/components/MetaDetailModal.tsx",
    "components/ShippingPlaceDetailModal.tsx": "domains/marketplace/components/ShippingPlaceDetailModal.tsx",
    "api/marketplace.ts": "domains/marketplace/api/marketplace.ts",
    "api/marketplaceSetting.ts": "domains/marketplace/api/marketplaceSetting.ts",
    "api/storeProductRegistration.ts": "domains/marketplace/api/storeProductRegistration.ts",
    "api/metaSearchHistory.ts": "domains/marketplace/api/metaSearchHistory.ts",
    
    # Product 도메인
    "components/ProductList.tsx": "domains/product/components/ProductList.tsx",
    "components/ProductList.css": "domains/product/components/ProductList.css",
    "components/CrawlingManager.tsx": "domains/product/components/CrawlingManager.tsx",
    "components/CrawlingManager.css": "domains/product/components/CrawlingManager.css",
    "components/CrawlingHistory.tsx": "domains/product/components/CrawlingHistory.tsx",
    "components/CrawlingHistory.css": "domains/product/components/CrawlingHistory.css",
    "components/CrawlingSiteList.tsx": "domains/product/components/CrawlingSiteList.tsx",
    "components/SchedulerList.tsx": "domains/product/components/SchedulerList.tsx",
    "components/SchedulerList.css": "domains/product/components/SchedulerList.css",
    "components/SchedulerAddModal.tsx": "domains/product/components/SchedulerAddModal.tsx",
    "components/SchedulerAddModal.css": "domains/product/components/SchedulerAddModal.css",
    "api/product.ts": "domains/product/api/product.ts",
    "api/crawling.ts": "domains/product/api/crawling.ts",
    "api/crawlingSite.ts": "domains/product/api/crawlingSite.ts",
    "api/scheduler.ts": "domains/product/api/scheduler.ts",
    
    # Seller 도메인
    "components/SellerDashboard.tsx": "domains/seller/components/SellerDashboard.tsx",
    "components/SellerDashboard.css": "domains/seller/components/SellerDashboard.css",
    "api/seller.ts": "domains/seller/api/seller.ts",
    
    # Payment 도메인
    "components/PaymentList.tsx": "domains/payment/components/PaymentList.tsx",
    "components/PaymentList.css": "domains/payment/components/PaymentList.css",
    "components/SubscriptionPlanList.tsx": "domains/payment/components/SubscriptionPlanList.tsx",
    "components/SubscriptionPlanList.css": "domains/payment/components/SubscriptionPlanList.css",
    "api/payment.ts": "domains/payment/api/payment.ts",
    "api/subscriptionPlan.ts": "domains/payment/api/subscriptionPlan.ts",
    
    # System 도메인
    "components/SystemLog.tsx": "domains/system/components/SystemLog.tsx",
    
    # Shared
    "components/base": "shared/components/base",
    "components/layout": "shared/components/layout",
    "components/ProtectedRoute.tsx": "shared/components/ProtectedRoute.tsx",
    "api/client.ts": "shared/api/client.ts",
    "utils": "shared/utils",
}

def move_files():
    """파일 및 디렉토리 이동"""
    moved = []
    failed = []
    
    for src, dst in MOVE_MAP.items():
        src_path = FRONTEND_SRC / src
        dst_path = FRONTEND_SRC / dst
        
        if not src_path.exists():
            print(f"[WARNING] Source file not found: {src}")
            continue
        
        try:
            # 대상 디렉토리 생성
            dst_path.parent.mkdir(parents=True, exist_ok=True)
            
            # 파일/디렉토리 이동
            if src_path.is_dir():
                if dst_path.exists():
                    # 디렉토리가 이미 존재하면 내용만 이동
                    for item in src_path.iterdir():
                        if item.name == "AutoSelling.code-workspace":
                            continue  # workspace 파일 제외
                        shutil.move(str(item), str(dst_path / item.name))
                else:
                    shutil.move(str(src_path), str(dst_path))
            else:
                shutil.move(str(src_path), str(dst_path))
            
            moved.append((src, dst))
            print(f"[OK] {src} -> {dst}")
        except Exception as e:
            failed.append((src, dst, str(e)))
            print(f"[FAIL] {src} -> {dst}: {e}")
    
    print(f"\n[SUCCESS] Moved: {len(moved)} files")
    if failed:
        print(f"[FAILED] {len(failed)} files")
        for src, dst, error in failed:
            print(f"  - {src}: {error}")
    
    return moved, failed

if __name__ == "__main__":
    print("프로젝트 구조 리팩토링 시작...\n")
    moved, failed = move_files()
    print("\n리팩토링 완료!")

