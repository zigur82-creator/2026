"""
Product Service - 상품 관리 마이크로서비스
"""
from fastapi import FastAPI, HTTPException, Depends, Query, Header, Request, Request as FastAPIRequest
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_, func, Integer, Date
from typing import List, Optional
from pydantic import BaseModel
from datetime import datetime, timedelta
import os
import asyncio
import json

from database import get_db, engine
from models import Base, CrawledProduct, CrawlingJob, CrawlingSite, Scheduler, SystemLog, User, UserGroup, PagePermission, Role, UserRole, GroupRoleAssignment, RolePagePermission, Menu, MarketplaceSite, UserMarketplaceSetting, RegisteredProduct, SubscriptionPlan, UserSubscription, Payment
from services.product_service import ProductService
from services.crawling_client import CrawlingClient
from services.auth_service import AuthService, UserCreate, UserLogin
import logging

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S'
)
logger = logging.getLogger(__name__)

# 데이터베이스 테이블 생성 (연결 실패 시에도 서비스는 계속 실행)
try:
    Base.metadata.create_all(bind=engine)
    logger.info("Database tables created successfully")
except Exception as e:
    logger.warning(f"Failed to create database tables (database may not be available): {str(e)}")
    logger.warning("Service will continue to run, but database operations may fail")

app = FastAPI(
    title="Product Service",
    description="상품 관리 마이크로서비스",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 의존성 주입
product_service = ProductService()
# 크롤링 모듈이 환경변수로 전달될 수 있음 (통합 실행 시)
crawling_module = None
if os.getenv("CRAWLING_MODULE_AVAILABLE") == "true":
    # 통합 실행 시 크롤링 모듈을 직접 전달받을 수 있도록 준비
    # 실제 모듈은 main.py에서 나중에 설정됨
    pass
crawling_client = CrawlingClient(
    base_url=os.getenv("CRAWLING_SERVICE_URL", "http://localhost:8002"),
    crawling_module=crawling_module  # 통합 실행 시 모듈 전달
)

# 스케줄러 서비스 초기화
from services.scheduler_service import SchedulerService
scheduler_service = SchedulerService(crawling_client)

# 통합 실행을 위해 외부에서 접근 가능하도록 export
__all__ = ['app', 'scheduler_service']

# 인증 서비스 초기화
auth_service = AuthService()

@app.get("/health")
async def health():
    """헬스체크"""
    return {"status": "healthy", "service": "product-service"}

# ========== 인증 API ==========

@app.post("/auth/signup", response_model=dict)
async def signup(user_data: UserCreate, db: Session = Depends(get_db)):
    """회원가입"""
    try:
        user = auth_service.create_user(db, user_data)
        return {
            "message": "회원가입에 성공했습니다.",
            "user": {
                "id": user.Id,
                "email": user.Email,
                "name": user.Name
            }
        }
    except HTTPException as e:
        raise e
    except Exception as e:
        logger.error(f"Signup error: {str(e)}")
        raise HTTPException(status_code=500, detail="회원가입 중 오류가 발생했습니다.")

@app.post("/auth/login", response_model=dict)
async def login(login_data: UserLogin, db: Session = Depends(get_db)):
    """로그인"""
    try:
        token_response = auth_service.login(db, login_data)
        return {
            "access_token": token_response.access_token,
            "refresh_token": token_response.refresh_token,
            "token_type": token_response.token_type,
            "user": {
                "id": token_response.user.id,
                "email": token_response.user.email,
                "name": token_response.user.name,
                "is_admin": token_response.user.is_admin
            }
        }
    except HTTPException as e:
        raise e
    except Exception as e:
        logger.error(f"Login error: {str(e)}")
        raise HTTPException(status_code=500, detail="로그인 중 오류가 발생했습니다.")

class RefreshTokenRequest(BaseModel):
    refresh_token: str

@app.post("/auth/refresh", response_model=dict)
async def refresh_token(request: RefreshTokenRequest, db: Session = Depends(get_db)):
    """토큰 갱신"""
    try:
        token_response = auth_service.refresh_access_token(db, request.refresh_token)
        return {
            "access_token": token_response.access_token,
            "refresh_token": token_response.refresh_token,
            "token_type": token_response.token_type,
            "user": {
                "id": token_response.user.id,
                "email": token_response.user.email,
                "name": token_response.user.name,
                "is_admin": token_response.user.is_admin
            }
        }
    except HTTPException as e:
        raise e
    except Exception as e:
        logger.error(f"Token refresh error: {str(e)}")
        raise HTTPException(status_code=500, detail="토큰 갱신 중 오류가 발생했습니다.")

@app.post("/auth/logout")
async def logout():
    """로그아웃 (클라이언트에서 토큰 삭제)"""
    return {"message": "로그아웃되었습니다."}

# ========== 권한 API ==========

def get_current_user(authorization: Optional[str] = Header(None), db: Session = Depends(get_db)) -> Optional[User]:
    """현재 사용자 조회 (토큰에서)"""
    from utils.jwt import verify_token
    
    if not authorization or not authorization.startswith("Bearer "):
        return None
    
    token = authorization.replace("Bearer ", "")
    
    try:
        payload = verify_token(token)
        if payload and payload.get("type") == "access":
            user_id = int(payload.get("sub"))
            return db.query(User).filter(User.Id == user_id).first()
    except Exception as e:
        logger.warning(f"Token verification failed: {str(e)}")
    
    return None

def get_role_priority(role_code: str) -> int:
    """역할 우선순위 반환 (높을수록 우선순위가 높음)"""
    priority_map = {
        'ADMIN': 100,
        'MANAGER': 80,
        'OPERATOR': 60,
        'USER': 40,
        'GUEST': 20,
    }
    return priority_map.get(role_code.upper(), 50)  # 기본 우선순위 50

def get_highest_priority_role(roles: list) -> Optional[Role]:
    """가장 높은 우선순위의 역할 반환"""
    if not roles:
        return None
    
    # 우선순위가 높은 순서로 정렬
    sorted_roles = sorted(roles, key=lambda r: get_role_priority(r.RoleCode), reverse=True)
    return sorted_roles[0]

def is_admin_user(user: User, db: Session) -> bool:
    """사용자가 관리자인지 확인"""
    if not user:
        return False
    
    role_ids = []
    
    # 개별 할당된 역할
    user_roles = db.query(UserRole).filter(UserRole.UserId == user.Id).all()
    if user_roles:
        role_ids.extend([ur.RoleId for ur in user_roles])
    
    # 그룹 단위로 할당된 역할
    if user.GroupId is not None:
        group_role_assignments = db.query(GroupRoleAssignment).filter(
            GroupRoleAssignment.GroupId == user.GroupId
        ).all()
        if group_role_assignments:
            role_ids.extend([gra.RoleId for gra in group_role_assignments])
    
    if not role_ids:
        return False
    
    roles = db.query(Role).filter(Role.Id.in_(role_ids)).all()
    return any(role.RoleCode == 'ADMIN' for role in roles)

@app.get("/api/auth/permissions")
async def get_user_permissions(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db)
):
    """사용자 권한 조회 (가장 높은 우선순위 역할의 권한만 반환)"""
    try:
        from utils.jwt import verify_token
        
        # Authorization 헤더에서 토큰 추출
        token = None
        if authorization and authorization.startswith("Bearer "):
            token = authorization.replace("Bearer ", "")
        
        if not token:
            return {
                "is_admin": False,
                "is_active": False,
                "permissions": []
            }
        
        # 토큰 검증 및 사용자 조회
        payload = verify_token(token)
        if not payload or payload.get("type") != "access":
            return {
                "is_admin": False,
                "is_active": False,
                "permissions": []
            }
        
        user_id = int(payload.get("sub"))
        user = db.query(User).filter(User.Id == user_id).first()
        if not user:
            return {
                "is_admin": False,
                "is_active": False,
                "permissions": []
            }
        
        # 사용자의 모든 역할 조회 (개별 할당 + 그룹 할당)
        # 1. 개별 할당된 역할
        individual_user_roles = db.query(UserRole).filter(
            UserRole.UserId == user.Id
        ).all()
        role_ids = [ur.RoleId for ur in individual_user_roles]
        
        # 2. 그룹 단위로 할당된 역할
        if user.GroupId is not None:
            group_role_assignments = db.query(GroupRoleAssignment).filter(
                GroupRoleAssignment.GroupId == user.GroupId
            ).all()
            group_role_ids = [gra.RoleId for gra in group_role_assignments]
            role_ids.extend(group_role_ids)
        
        if not role_ids:
            return {
                "is_admin": False,
                "is_active": user.IsActive,
                "permissions": []
            }
        
        # 역할 정보 조회
        roles = db.query(Role).filter(Role.Id.in_(role_ids)).all()
        
        # 가장 높은 우선순위의 역할 선택
        highest_priority_role = get_highest_priority_role(roles)
        if not highest_priority_role:
            return {
                "is_admin": False,
                "is_active": user.IsActive,
                "permissions": []
            }
        
        # 가장 높은 우선순위 역할의 권한만 조회
        role_permissions = db.query(RolePagePermission).filter(
            RolePagePermission.RoleId == highest_priority_role.Id,
            RolePagePermission.HasAccess == True
        ).all()
        
        # 페이지 권한 정보 수집 (중복 제거)
        permission_paths = set()
        permissions = []
        
        # 역할 기반 권한만 사용
        for rp in role_permissions:
            page_perm = db.query(PagePermission).filter(
                PagePermission.Id == rp.PagePermissionId,
                PagePermission.IsActive == True
            ).first()
            if page_perm and page_perm.PagePath not in permission_paths:
                permission_paths.add(page_perm.PagePath)
                permissions.append({
                    "page_path": page_perm.PagePath,
                    "page_name": page_perm.PageName,
                    "role_code": page_perm.RoleCode
                })
        
        # 관리자 역할 확인 (ADMIN 역할을 가진 사용자)
        is_admin = highest_priority_role.RoleCode == 'ADMIN'
        
        return {
            "is_admin": is_admin,
            "is_active": user.IsActive,
            "permissions": permissions
        }
    except Exception as e:
        logger.error(f"Error getting user permissions: {str(e)}")
        return {
            "is_admin": False,
            "is_active": False,
            "permissions": []
        }

class CheckPagePermissionRequest(BaseModel):
    page_path: str

@app.post("/api/auth/check-page-permission")
async def check_page_permission(
    request: CheckPagePermissionRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db)
):
    """페이지 접근 권한 체크"""
    try:
        from utils.jwt import verify_token
        
        # Authorization 헤더에서 토큰 추출
        token = None
        if authorization and authorization.startswith("Bearer "):
            token = authorization.replace("Bearer ", "")
        
        if not token:
            return {"has_access": False, "reason": "인증되지 않은 사용자입니다."}
        
        # 토큰 검증 및 사용자 조회
        payload = verify_token(token)
        if not payload or payload.get("type") != "access":
            return {"has_access": False, "reason": "유효하지 않은 토큰입니다."}
        
        user_id = int(payload.get("sub"))
        user = db.query(User).filter(User.Id == user_id).first()
        if not user:
            return {"has_access": False, "reason": "사용자를 찾을 수 없습니다."}
        
        if not user.IsActive:
            return {"has_access": False, "reason": "비활성화된 계정입니다."}
        
        # 페이지 권한 조회
        page_permission = db.query(PagePermission).filter(
            PagePermission.PagePath == request.page_path,
            PagePermission.IsActive == True
        ).first()
        
        # 페이지 권한이 정의되지 않은 경우 기본적으로 접근 허용
        if not page_permission:
            return {"has_access": True, "reason": "권한 제한이 없는 페이지입니다."}
        
        # 사용자의 역할 확인 (개별 할당 + 그룹 할당)
        # 1. 개별 할당된 역할
        individual_user_roles = db.query(UserRole).filter(UserRole.UserId == user.Id).all()
        role_ids = [ur.RoleId for ur in individual_user_roles]
        
        # 2. 그룹 단위로 할당된 역할
        if user.GroupId is not None:
            group_role_assignments = db.query(GroupRoleAssignment).filter(
                GroupRoleAssignment.GroupId == user.GroupId
            ).all()
            group_role_ids = [gra.RoleId for gra in group_role_assignments]
            role_ids.extend(group_role_ids)
        
        # 역할이 없는 경우 접근 거부
        if not role_ids:
            return {"has_access": False, "reason": "사용자에게 할당된 역할이 없습니다."}
        
        # 역할 정보 조회
        roles = db.query(Role).filter(Role.Id.in_(role_ids)).all()
        
        # 가장 높은 우선순위의 역할 선택
        highest_priority_role = get_highest_priority_role(roles)
        if not highest_priority_role:
            return {"has_access": False, "reason": "유효한 역할을 찾을 수 없습니다."}
        
        # 가장 높은 우선순위 역할의 권한만 확인
        role_page_permission = db.query(RolePagePermission).filter(
            RolePagePermission.RoleId == highest_priority_role.Id,
            RolePagePermission.PagePermissionId == page_permission.Id,
            RolePagePermission.HasAccess == True
        ).first()
        
        if role_page_permission:
            return {"has_access": True, "reason": f"역할({highest_priority_role.RoleCode})을 통한 페이지 접근 권한이 있습니다."}
        
        return {"has_access": False, "reason": "페이지 접근 권한이 없습니다."}
            
    except Exception as e:
        logger.error(f"Error checking page permission: {str(e)}")
        return {"has_access": False, "reason": f"권한 체크 중 오류가 발생했습니다: {str(e)}"}

@app.get("/api/auth/pages")
async def get_all_pages(db: Session = Depends(get_db)):
    """모든 페이지 권한 목록 조회"""
    try:
        pages = db.query(PagePermission).filter(
            PagePermission.IsActive == True
        ).all()
        
        return {
            "pages": [
                {
                    "id": page.Id,
                    "page_path": page.PagePath,
                    "page_name": page.PageName,
                    "description": page.Description,
                    "role_code": page.RoleCode
                }
                for page in pages
            ]
        }
    except Exception as e:
        logger.error(f"Error getting pages: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== Role API ==========

class RoleCreate(BaseModel):
    role_code: str
    role_name: str
    description: Optional[str] = None

class RoleUpdate(BaseModel):
    role_name: str
    description: Optional[str] = None
    is_active: Optional[bool] = None

@app.get("/api/admin/roles")
async def get_roles(
    search_text: Optional[str] = Query(None),
    offset: int = Query(0, ge=0),
    count: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """역할 목록 조회"""
    try:
        query = db.query(Role)
        
        if search_text:
            query = query.filter(
                (Role.RoleCode.contains(search_text)) |
                (Role.RoleName.contains(search_text))
            )
        
        total = query.count()
        roles = query.order_by(Role.CreatedAt.desc()).offset(offset).limit(count).all()
        
        return {
            "items": [
                {
                    "id": role.Id,
                    "role_code": role.RoleCode,
                    "role_name": role.RoleName,
                    "description": role.Description,
                    "is_active": role.IsActive,
                    "is_default_for_anonymous": getattr(role, 'IsDefaultForAnonymous', False),
                    "created_at": role.CreatedAt.isoformat() if role.CreatedAt else None,
                    "updated_at": role.UpdatedAt.isoformat() if role.UpdatedAt else None,
                }
                for role in roles
            ],
            "total": total,
            "offset": offset,
            "count": count
        }
    except Exception as e:
        logger.error(f"Error getting roles: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/admin/roles/{role_code}")
async def get_role(role_code: str, db: Session = Depends(get_db)):
    """역할 상세 조회"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        return {
            "id": role.Id,
            "role_code": role.RoleCode,
            "role_name": role.RoleName,
            "description": role.Description,
            "is_active": role.IsActive,
            "is_default_for_anonymous": getattr(role, 'IsDefaultForAnonymous', False),
            "created_at": role.CreatedAt.isoformat() if role.CreatedAt else None,
            "updated_at": role.UpdatedAt.isoformat() if role.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting role: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/admin/roles")
async def create_role(role_data: RoleCreate, db: Session = Depends(get_db)):
    """역할 생성"""
    try:
        # 중복 체크
        existing_role = db.query(Role).filter(Role.RoleCode == role_data.role_code).first()
        if existing_role:
            raise HTTPException(status_code=400, detail="이미 존재하는 역할 코드입니다.")
        
        role = Role(
            RoleCode=role_data.role_code,
            RoleName=role_data.role_name,
            Description=role_data.description,
            IsActive=True
        )
        
        db.add(role)
        db.commit()
        db.refresh(role)
        
        return {
            "id": role.Id,
            "role_code": role.RoleCode,
            "role_name": role.RoleName,
            "description": role.Description,
            "is_active": role.IsActive,
            "is_default_for_anonymous": getattr(role, 'IsDefaultForAnonymous', False),
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating role: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/admin/roles/{role_code}")
async def update_role(role_code: str, role_data: RoleUpdate, db: Session = Depends(get_db)):
    """역할 수정"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        role.RoleName = role_data.role_name
        if role_data.description is not None:
            role.Description = role_data.description
        if role_data.is_active is not None:
            role.IsActive = role_data.is_active
        
        db.commit()
        db.refresh(role)
        
        return {
            "id": role.Id,
            "role_code": role.RoleCode,
            "role_name": role.RoleName,
            "description": role.Description,
            "is_active": role.IsActive,
            "is_default_for_anonymous": getattr(role, 'IsDefaultForAnonymous', False),
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating role: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/admin/roles/{role_code}")
async def delete_role(role_code: str, db: Session = Depends(get_db)):
    """역할 삭제"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        db.delete(role)
        db.commit()
        
        return {"message": "역할이 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting role: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== Role Page Permissions API ==========

class RolePagePermissionUpdate(BaseModel):
    page_permissions: list[dict] = []

@app.get("/api/admin/roles/{role_code}/page-permissions")
async def get_role_page_permissions(role_code: str, db: Session = Depends(get_db)):
    """역할별 페이지 권한 조회"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        # 모든 페이지 권한 조회
        all_pages = db.query(PagePermission).filter(PagePermission.IsActive == True).all()
        
        # 역할별 페이지 권한 조회
        role_permissions = db.query(RolePagePermission).filter(
            RolePagePermission.RoleId == role.Id
        ).all()
        
        role_permission_map = {rp.PagePermissionId: rp for rp in role_permissions}
        
        return [
            {
                "page_id": page.Id,
                "page_path": page.PagePath,
                "page_name": page.PageName,
                "has_access": role_permission_map.get(page.Id).HasAccess if page.Id in role_permission_map else False,
                "can_read": role_permission_map.get(page.Id).CanRead if page.Id in role_permission_map else False,
                "can_write": role_permission_map.get(page.Id).CanWrite if page.Id in role_permission_map else False,
                "can_delete": role_permission_map.get(page.Id).CanDelete if page.Id in role_permission_map else False,
            }
            for page in all_pages
        ]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting role page permissions: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/admin/roles/{role_code}/page-permissions")
async def update_role_page_permissions(
    role_code: str,
    request: RolePagePermissionUpdate,
    db: Session = Depends(get_db)
):
    """역할별 페이지 권한 수정"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        logger.info(f"[update_role_page_permissions] 시작: role_code={role_code}, 권한 개수={len(request.page_permissions)}")
        
        # 기존 권한 삭제
        deleted_count = db.query(RolePagePermission).filter(
            RolePagePermission.RoleId == role.Id
        ).delete()
        logger.info(f"[update_role_page_permissions] 기존 권한 삭제: {deleted_count}개")
        
        # 새로운 권한 추가
        created_count = 0
        for perm in request.page_permissions:
            has_access = perm.get("has_access", False)
            can_read = perm.get("can_read", False)
            can_write = perm.get("can_write", False)
            can_delete = perm.get("can_delete", False)
            
            # 하나라도 권한이 있으면 레코드 생성
            if has_access or can_read or can_write or can_delete:
                role_page_perm = RolePagePermission(
                    RoleId=role.Id,
                    PagePermissionId=perm["page_id"],
                    HasAccess=has_access,
                    CanRead=can_read,
                    CanWrite=can_write,
                    CanDelete=can_delete
                )
                db.add(role_page_perm)
                created_count += 1
                
                # 처음 3개만 상세 로그
                if created_count <= 3:
                    logger.info(f"[update_role_page_permissions] 권한 추가: page_id={perm['page_id']}, "
                               f"has_access={has_access}, can_read={can_read}, can_write={can_write}, can_delete={can_delete}")
        
        db.commit()
        
        logger.info(f"[update_role_page_permissions] 완료: 새 권한 {created_count}개 생성")
        
        return {"message": "페이지 권한이 업데이트되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"[update_role_page_permissions] Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== Role Users API ==========

class RoleUserUpdate(BaseModel):
    user_roles: list[dict] = []

@app.get("/api/admin/roles/{role_code}/users")
async def get_role_users(
    role_code: str,
    search_text: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """역할별 사용자 조회"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        # 모든 사용자 조회 (검색 필터 적용)
        query = db.query(User).filter(User.IsActive == True)
        
        if search_text:
            search_pattern = f"%{search_text.lower()}%"
            logging.info(f"[get_role_users] 검색 필터 적용: role_code={role_code}, search_text={search_text}, pattern={search_pattern}")
            query = query.filter(
                or_(
                    func.lower(User.Email).like(search_pattern),
                    func.lower(User.Name).like(search_pattern)
                )
            )
        else:
            logging.info(f"[get_role_users] 검색 필터 없음: role_code={role_code}")
        
        all_users = query.all()
        logging.info(f"[get_role_users] 조회 결과: role_code={role_code}, search_text={search_text}, user_count={len(all_users)}")
        
        # 역할에 할당된 사용자 조회
        role_users = db.query(UserRole).filter(
            UserRole.RoleId == role.Id
        ).all()
        
        role_user_ids = {ru.UserId for ru in role_users}
        
        return [
            {
                "user_id": user.Id,
                "user_email": user.Email,
                "user_name": user.Name,
                "has_role": user.Id in role_user_ids,
            }
            for user in all_users
        ]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting role users: {str(e)}")
        error_str = str(e).lower()
        # 데이터베이스 연결 오류인 경우 503 반환
        if any(keyword in error_str for keyword in ["connection", "database", "timeout", "network"]):
            raise HTTPException(status_code=503, detail=f"데이터베이스 연결 실패: {str(e)}")
        raise HTTPException(status_code=500, detail=f"서버 오류: {str(e)}")

@app.put("/api/admin/roles/{role_code}/users")
async def update_role_users(
    role_code: str,
    request: RoleUserUpdate,
    db: Session = Depends(get_db)
):
    """역할별 사용자 수정"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        # 기존 사용자 역할 삭제
        db.query(UserRole).filter(
            UserRole.RoleId == role.Id
        ).delete()
        
        # 새로운 사용자 역할 추가
        for user_role in request.user_roles:
            if user_role.get("has_role", False):
                user_role_obj = UserRole(
                    UserId=user_role["user_id"],
                    RoleId=role.Id
                )
                db.add(user_role_obj)
        
        db.commit()
        
        return {"message": "사용자 역할이 업데이트되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating role users: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== Group Role Assignment API ==========

class GroupRoleUpdate(BaseModel):
    group_ids: List[int]

@app.get("/api/admin/roles/{role_code}/groups")
async def get_role_groups(
    role_code: str,
    db: Session = Depends(get_db)
):
    """역할별 그룹 조회 (그룹 단위 할당)"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        # 역할에 할당된 그룹 조회
        group_assignments = db.query(GroupRoleAssignment).filter(
            GroupRoleAssignment.RoleId == role.Id
        ).all()
        
        assigned_group_ids = {ga.GroupId for ga in group_assignments}
        
        # 모든 그룹 조회
        all_groups = db.query(UserGroup).all()
        
        return [
            {
                "id": group.Id,
                "group_name": group.GroupName,
                "description": group.Description,
                "has_role": group.Id in assigned_group_ids,
            }
            for group in all_groups
        ]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting role groups: {str(e)}")
        error_str = str(e).lower()
        if any(keyword in error_str for keyword in ["connection", "database", "timeout", "network"]):
            raise HTTPException(status_code=503, detail=f"데이터베이스 연결 실패: {str(e)}")
        raise HTTPException(status_code=500, detail=f"서버 오류: {str(e)}")

@app.put("/api/admin/roles/{role_code}/groups")
async def update_role_groups(
    role_code: str,
    request: GroupRoleUpdate,
    db: Session = Depends(get_db)
):
    """역할별 그룹 수정 (그룹 단위 할당)"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        # 기존 그룹 할당 삭제
        db.query(GroupRoleAssignment).filter(
            GroupRoleAssignment.RoleId == role.Id
        ).delete()
        
        # 새로운 그룹 할당 추가
        for group_id in request.group_ids:
            group_assignment = GroupRoleAssignment(
                GroupId=group_id,
                RoleId=role.Id
            )
            db.add(group_assignment)
        
        db.commit()
        
        return {"message": "그룹 역할이 업데이트되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating role groups: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== Anonymous Default Role API ==========

class SetAnonymousDefaultRoleRequest(BaseModel):
    is_default: bool

@app.put("/api/admin/roles/{role_code}/anonymous-default")
async def set_anonymous_default_role(
    role_code: str,
    request: SetAnonymousDefaultRoleRequest,
    db: Session = Depends(get_db)
):
    """비로그인 사용자 기본 역할 설정"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        # 다른 역할들의 비로그인 기본 설정 해제 (하나만 설정 가능)
        if request.is_default:
            db.query(Role).filter(
                Role.Id != role.Id
            ).update({"IsDefaultForAnonymous": False})
        
        # 현재 역할의 비로그인 기본 설정 업데이트
        role.IsDefaultForAnonymous = request.is_default
        
        db.commit()
        db.refresh(role)
        
        return {
            "message": "비로그인 기본 역할이 설정되었습니다." if request.is_default else "비로그인 기본 역할이 해제되었습니다.",
            "role_code": role.RoleCode,
            "is_default_for_anonymous": getattr(role, 'IsDefaultForAnonymous', False),
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error setting anonymous default role: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/admin/roles/{role_code}/anonymous-default")
async def get_anonymous_default_role(role_code: str, db: Session = Depends(get_db)):
    """비로그인 사용자 기본 역할 조회"""
    try:
        role = db.query(Role).filter(Role.RoleCode == role_code).first()
        if not role:
            raise HTTPException(status_code=404, detail="역할을 찾을 수 없습니다.")
        
        return {
            "role_code": role.RoleCode,
            "is_default_for_anonymous": getattr(role, 'IsDefaultForAnonymous', False),
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting anonymous default role: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 메뉴 관리 ==========

class MenuCreate(BaseModel):
    menu_key: str
    label: str
    icon_path: Optional[str] = None
    parent_id: Optional[int] = None
    sort_order: int = 0
    is_active: bool = True

class MenuUpdate(BaseModel):
    menu_key: Optional[str] = None
    label: Optional[str] = None
    icon_path: Optional[str] = None
    parent_id: Optional[int] = None
    sort_order: Optional[int] = None
    is_active: Optional[bool] = None

def build_menu_tree(menus: List[Menu], parent_id: Optional[int] = None, db: Session = None) -> List[dict]:
    """메뉴를 트리 구조로 변환"""
    result = []
    for menu in menus:
        if menu.ParentId == parent_id:
            children = build_menu_tree(menus, menu.Id, db)
            
            # 수정자 정보 조회
            created_by_name = None
            updated_by_name = None
            if db:
                if menu.CreatedBy:
                    creator = db.query(User).filter(User.Id == menu.CreatedBy).first()
                    created_by_name = creator.Name if creator else None
                if menu.UpdatedBy:
                    updater = db.query(User).filter(User.Id == menu.UpdatedBy).first()
                    updated_by_name = updater.Name if updater else None
            
            result.append({
                "id": menu.Id,
                "key": menu.MenuKey,
                "label": menu.Label,
                "icon_path": menu.IconPath,
                "parent_id": menu.ParentId,
                "sort_order": menu.SortOrder,
                "is_active": menu.IsActive,
                "created_at": menu.CreatedAt.isoformat() if menu.CreatedAt else None,
                "updated_at": menu.UpdatedAt.isoformat() if menu.UpdatedAt else None,
                "created_by": created_by_name,
                "updated_by": updated_by_name,
                "children": children if children else None,
            })
    return sorted(result, key=lambda x: x["sort_order"])

@app.get("/api/admin/menus")
async def get_menus(
    is_active: Optional[bool] = Query(None),
    db: Session = Depends(get_db)
):
    """메뉴 목록 조회 (트리 구조)"""
    try:
        query = db.query(Menu)
        
        if is_active is not None:
            query = query.filter(Menu.IsActive == is_active)
        
        menus = query.order_by(Menu.SortOrder).all()
        tree = build_menu_tree(menus, None, db)
        
        return tree
    except Exception as e:
        logger.error(f"Error getting menus: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/admin/menus/{menu_id}")
async def get_menu(menu_id: int, db: Session = Depends(get_db)):
    """메뉴 상세 조회"""
    try:
        menu = db.query(Menu).filter(Menu.Id == menu_id).first()
        if not menu:
            raise HTTPException(status_code=404, detail="메뉴를 찾을 수 없습니다.")
        
        # 수정자 정보 조회
        created_by_name = None
        updated_by_name = None
        if menu.CreatedBy:
            creator = db.query(User).filter(User.Id == menu.CreatedBy).first()
            created_by_name = creator.Name if creator else None
        if menu.UpdatedBy:
            updater = db.query(User).filter(User.Id == menu.UpdatedBy).first()
            updated_by_name = updater.Name if updater else None
        
        return {
            "id": menu.Id,
            "key": menu.MenuKey,
            "label": menu.Label,
            "icon_path": menu.IconPath,
            "parent_id": menu.ParentId,
            "sort_order": menu.SortOrder,
            "is_active": menu.IsActive,
            "created_at": menu.CreatedAt.isoformat() if menu.CreatedAt else None,
            "updated_at": menu.UpdatedAt.isoformat() if menu.UpdatedAt else None,
            "created_by": created_by_name,
            "updated_by": updated_by_name,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting menu: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/admin/menus")
async def create_menu(
    menu_data: MenuCreate, 
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """메뉴 생성"""
    try:
        # 중복 체크 (menu_key + label 조합)
        existing_menu = db.query(Menu).filter(
            Menu.MenuKey == menu_data.menu_key,
            Menu.Label == menu_data.label
        ).first()
        if existing_menu:
            raise HTTPException(status_code=400, detail="이미 존재하는 메뉴 키와 메뉴명 조합입니다.")
        
        # 부모 메뉴 존재 확인
        if menu_data.parent_id:
            parent = db.query(Menu).filter(Menu.Id == menu_data.parent_id).first()
            if not parent:
                raise HTTPException(status_code=400, detail="부모 메뉴를 찾을 수 없습니다.")
        
        menu = Menu(
            MenuKey=menu_data.menu_key,
            Label=menu_data.label,
            IconPath=menu_data.icon_path,
            ParentId=menu_data.parent_id,
            SortOrder=menu_data.sort_order,
            IsActive=menu_data.is_active,
            CreatedBy=current_user.Id if current_user else None,
            UpdatedBy=current_user.Id if current_user else None
        )
        
        db.add(menu)
        db.commit()
        db.refresh(menu)
        
        # 메뉴 생성 시 페이지 권한 자동 추가
        # 이미 존재하는지 확인
        existing_page_perm = db.query(PagePermission).filter(
            PagePermission.PagePath == menu_data.menu_key
        ).first()
        
        if not existing_page_perm:
            # 기본적으로 ADMIN 역할 권한으로 추가 (admin 경로인 경우)
            role_code = 'ADMIN' if menu_data.menu_key.startswith('/admin') else None
            
            page_permission = PagePermission(
                PagePath=menu_data.menu_key,
                PageName=menu_data.label,
                Description=f"{menu_data.label} 페이지",
                RoleCode=role_code,
                IsActive=menu_data.is_active
            )
            db.add(page_permission)
            db.commit()
            logger.info(f"페이지 권한이 자동으로 추가되었습니다: {menu_data.menu_key}")
        
        # 수정자 정보 조회
        created_by_name = None
        updated_by_name = None
        if menu.CreatedBy:
            creator = db.query(User).filter(User.Id == menu.CreatedBy).first()
            created_by_name = creator.Name if creator else None
        if menu.UpdatedBy:
            updater = db.query(User).filter(User.Id == menu.UpdatedBy).first()
            updated_by_name = updater.Name if updater else None
        
        return {
            "id": menu.Id,
            "key": menu.MenuKey,
            "label": menu.Label,
            "icon_path": menu.IconPath,
            "parent_id": menu.ParentId,
            "sort_order": menu.SortOrder,
            "is_active": menu.IsActive,
            "created_at": menu.CreatedAt.isoformat() if menu.CreatedAt else None,
            "updated_at": menu.UpdatedAt.isoformat() if menu.UpdatedAt else None,
            "created_by": created_by_name,
            "updated_by": updated_by_name,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating menu: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/admin/menus/{menu_id}")
async def update_menu(
    menu_id: int, 
    menu_data: MenuUpdate, 
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """메뉴 수정"""
    try:
        menu = db.query(Menu).filter(Menu.Id == menu_id).first()
        if not menu:
            raise HTTPException(status_code=404, detail="메뉴를 찾을 수 없습니다.")
        
        # 부모 메뉴 존재 확인 (순환 참조 방지)
        if menu_data.parent_id is not None:
            if menu_data.parent_id == menu_id:
                raise HTTPException(status_code=400, detail="자기 자신을 부모로 설정할 수 없습니다.")
            
            if menu_data.parent_id != 0:  # 0은 루트를 의미
                parent = db.query(Menu).filter(Menu.Id == menu_data.parent_id).first()
                if not parent:
                    raise HTTPException(status_code=400, detail="부모 메뉴를 찾을 수 없습니다.")
                
                # 순환 참조 체크
                def check_circular(parent_id: int, target_id: int) -> bool:
                    if parent_id == target_id:
                        return True
                    parent_menu = db.query(Menu).filter(Menu.Id == parent_id).first()
                    if parent_menu and parent_menu.ParentId:
                        return check_circular(parent_menu.ParentId, target_id)
                    return False
                
                if check_circular(menu_data.parent_id, menu_id):
                    raise HTTPException(status_code=400, detail="순환 참조가 발생합니다.")
        
        # 중복 체크 (menu_key + label 조합, 자기 자신 제외)
        menu_key_to_check = menu_data.menu_key if menu_data.menu_key is not None else menu.MenuKey
        label_to_check = menu_data.label if menu_data.label is not None else menu.Label
        
        existing_menu = db.query(Menu).filter(
            Menu.MenuKey == menu_key_to_check,
            Menu.Label == label_to_check,
            Menu.Id != menu_id
        ).first()
        if existing_menu:
            raise HTTPException(status_code=400, detail="이미 존재하는 메뉴 키와 메뉴명 조합입니다.")
        
        if menu_data.menu_key is not None:
            menu.MenuKey = menu_data.menu_key
        if menu_data.label is not None:
            menu.Label = menu_data.label
        if menu_data.icon_path is not None:
            menu.IconPath = menu_data.icon_path
        if menu_data.parent_id is not None:
            menu.ParentId = menu_data.parent_id if menu_data.parent_id != 0 else None
        if menu_data.sort_order is not None:
            menu.SortOrder = menu_data.sort_order
        if menu_data.is_active is not None:
            menu.IsActive = menu_data.is_active
        
        menu.UpdatedAt = datetime.now()
        if current_user:
            menu.UpdatedBy = current_user.Id
        
        db.commit()
        db.refresh(menu)
        
        # 메뉴 수정 시 페이지 권한도 업데이트
        old_page_path = None
        if menu_data.menu_key is not None and menu_data.menu_key != menu.MenuKey:
            # 메뉴 키가 변경되면 이전 경로 저장
            old_page_path = menu.MenuKey
        
        # 페이지 권한 업데이트 또는 생성
        page_permission = db.query(PagePermission).filter(
            PagePermission.PagePath == (old_page_path if old_page_path else menu.MenuKey)
        ).first()
        
        if page_permission:
            # 기존 페이지 권한 업데이트
            if menu_data.menu_key is not None:
                page_permission.PagePath = menu_data.menu_key
            if menu_data.label is not None:
                page_permission.PageName = menu_data.label
            if menu_data.is_active is not None:
                page_permission.IsActive = menu_data.is_active
            page_permission.UpdatedAt = datetime.now()
        else:
            # 페이지 권한이 없으면 생성
            role_code = 'ADMIN' if menu.MenuKey.startswith('/admin') else None
            page_permission = PagePermission(
                PagePath=menu.MenuKey,
                PageName=menu.Label,
                Description=f"{menu.Label} 페이지",
                RoleCode=role_code,
                IsActive=menu.IsActive
            )
            db.add(page_permission)
        
        db.commit()
        db.refresh(menu)
        
        # 수정자 정보 조회
        created_by_name = None
        updated_by_name = None
        if menu.CreatedBy:
            creator = db.query(User).filter(User.Id == menu.CreatedBy).first()
            created_by_name = creator.Name if creator else None
        if menu.UpdatedBy:
            updater = db.query(User).filter(User.Id == menu.UpdatedBy).first()
            updated_by_name = updater.Name if updater else None
        
        return {
            "id": menu.Id,
            "key": menu.MenuKey,
            "label": menu.Label,
            "icon_path": menu.IconPath,
            "parent_id": menu.ParentId,
            "sort_order": menu.SortOrder,
            "is_active": menu.IsActive,
            "created_at": menu.CreatedAt.isoformat() if menu.CreatedAt else None,
            "updated_at": menu.UpdatedAt.isoformat() if menu.UpdatedAt else None,
            "created_by": created_by_name,
            "updated_by": updated_by_name,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating menu: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

def delete_menu_recursive(menu_id: int, db: Session):
    """재귀적으로 메뉴와 하위 메뉴 삭제"""
    # 하위 메뉴 조회
    children = db.query(Menu).filter(Menu.ParentId == menu_id).all()
    
    # 하위 메뉴들을 먼저 재귀적으로 삭제
    for child in children:
        delete_menu_recursive(child.Id, db)
    
    # 현재 메뉴 삭제
    menu = db.query(Menu).filter(Menu.Id == menu_id).first()
    if menu:
        db.delete(menu)

@app.delete("/api/admin/menus/{menu_id}")
async def delete_menu(menu_id: int, db: Session = Depends(get_db)):
    """메뉴 삭제 (하위 메뉴 포함)"""
    try:
        menu = db.query(Menu).filter(Menu.Id == menu_id).first()
        if not menu:
            raise HTTPException(status_code=404, detail="메뉴를 찾을 수 없습니다.")
        
        # 재귀적으로 메뉴와 하위 메뉴 삭제
        delete_menu_recursive(menu_id, db)
        db.commit()
        
        return {"message": "메뉴가 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting menu: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 사용자 그룹 관리 ==========

class UserGroupCreate(BaseModel):
    group_name: str
    description: Optional[str] = None

class UserGroupUpdate(BaseModel):
    group_name: Optional[str] = None
    description: Optional[str] = None

@app.get("/api/admin/user-groups")
async def get_user_groups(
    search_text: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """사용자 그룹 목록 조회 (미지정 그룹 포함)"""
    try:
        query = db.query(UserGroup)
        
        if search_text:
            query = query.filter(
                (UserGroup.GroupName.contains(search_text)) |
                (UserGroup.Description.contains(search_text))
            )
        
        groups = query.order_by(UserGroup.GroupName).all()
        
        # 각 그룹의 사용자 수 계산
        group_user_counts = {}
        for group in groups:
            user_count = db.query(User).filter(User.GroupId == group.Id).count()
            group_user_counts[group.Id] = user_count
        
        # 미지정 그룹의 사용자 수 계산
        unassigned_user_count = db.query(User).filter(User.GroupId.is_(None)).count()
        
        # 미지정 그룹 추가 (가상 그룹, id는 0으로 설정)
        unassigned_group = {
            "id": 0,
            "group_name": "미지정",
            "description": "그룹이 할당되지 않은 사용자",
            "user_count": unassigned_user_count,
            "created_at": None,
            "updated_at": None,
        }
        
        # 검색어가 없거나 "미지정"이 포함된 경우 미지정 그룹 추가
        if not search_text or "미지정" in search_text:
            items = [unassigned_group] + [
                {
                    "id": group.Id,
                    "group_name": group.GroupName,
                    "description": group.Description,
                    "user_count": group_user_counts.get(group.Id, 0),
                    "created_at": group.CreatedAt.isoformat() if group.CreatedAt else None,
                    "updated_at": group.UpdatedAt.isoformat() if group.UpdatedAt else None,
                }
                for group in groups
            ]
        else:
            items = [
                {
                    "id": group.Id,
                    "group_name": group.GroupName,
                    "description": group.Description,
                    "user_count": group_user_counts.get(group.Id, 0),
                    "created_at": group.CreatedAt.isoformat() if group.CreatedAt else None,
                    "updated_at": group.UpdatedAt.isoformat() if group.UpdatedAt else None,
                }
                for group in groups
            ]
        
        return {
            "items": items,
            "total": len(items)
        }
    except Exception as e:
        logger.error(f"Error getting user groups: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/admin/user-groups/{group_id}")
async def get_user_group(group_id: int, db: Session = Depends(get_db)):
    """사용자 그룹 상세 조회"""
    try:
        group = db.query(UserGroup).filter(UserGroup.Id == group_id).first()
        if not group:
            raise HTTPException(status_code=404, detail="사용자 그룹을 찾을 수 없습니다.")
        
        return {
            "id": group.Id,
            "group_name": group.GroupName,
            "description": group.Description,
            "created_at": group.CreatedAt.isoformat() if group.CreatedAt else None,
            "updated_at": group.UpdatedAt.isoformat() if group.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting user group: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/admin/user-groups")
async def create_user_group(group_data: UserGroupCreate, db: Session = Depends(get_db)):
    """사용자 그룹 생성"""
    try:
        group = UserGroup(
            GroupName=group_data.group_name,
            Description=group_data.description
        )
        
        db.add(group)
        db.commit()
        db.refresh(group)
        
        return {
            "id": group.Id,
            "group_name": group.GroupName,
            "description": group.Description,
            "created_at": group.CreatedAt.isoformat() if group.CreatedAt else None,
            "updated_at": group.UpdatedAt.isoformat() if group.UpdatedAt else None,
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating user group: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/admin/user-groups/{group_id}")
async def update_user_group(group_id: int, group_data: UserGroupUpdate, db: Session = Depends(get_db)):
    """사용자 그룹 수정"""
    try:
        group = db.query(UserGroup).filter(UserGroup.Id == group_id).first()
        if not group:
            raise HTTPException(status_code=404, detail="사용자 그룹을 찾을 수 없습니다.")
        
        if group_data.group_name is not None:
            group.GroupName = group_data.group_name
        if group_data.description is not None:
            group.Description = group_data.description
        
        group.UpdatedAt = datetime.now()
        
        db.commit()
        db.refresh(group)
        
        return {
            "id": group.Id,
            "group_name": group.GroupName,
            "description": group.Description,
            "created_at": group.CreatedAt.isoformat() if group.CreatedAt else None,
            "updated_at": group.UpdatedAt.isoformat() if group.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating user group: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/admin/user-groups/{group_id}")
async def delete_user_group(group_id: int, db: Session = Depends(get_db)):
    """사용자 그룹 삭제"""
    try:
        group = db.query(UserGroup).filter(UserGroup.Id == group_id).first()
        if not group:
            raise HTTPException(status_code=404, detail="사용자 그룹을 찾을 수 없습니다.")
        
        # 그룹에 속한 사용자 수 확인
        user_count = db.query(User).filter(User.GroupId == group_id).count()
        if user_count > 0:
            raise HTTPException(
                status_code=400, 
                detail=f"해당 그룹에 속한 사용자가 {user_count}명 있습니다. 먼저 사용자를 다른 그룹으로 이동하거나 그룹을 해제해주세요."
            )
        
        db.delete(group)
        db.commit()
        
        return {"message": "사용자 그룹이 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting user group: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 사용자 관리 ==========

@app.get("/api/admin/users")
async def get_users(
    group_id: Optional[int] = Query(None),
    search_text: Optional[str] = Query(None),
    offset: int = Query(0, ge=0),
    count: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """사용자 목록 조회 (group_id가 0이면 미지정 그룹 조회)"""
    try:
        query = db.query(User)
        
        if group_id is not None:
            if group_id == 0:
                # 미지정 그룹: GroupId가 NULL인 사용자
                query = query.filter(User.GroupId.is_(None))
            else:
                query = query.filter(User.GroupId == group_id)
        
        if search_text:
            search_pattern = f"%{search_text.lower()}%"
            query = query.filter(
                or_(
                    func.lower(User.Email).like(search_pattern),
                    func.lower(User.Name).like(search_pattern)
                )
            )
        
        total = query.count()
        users = query.order_by(User.CreatedAt.desc()).offset(offset).limit(count).all()
        
        return {
            "items": [
                {
                    "id": user.Id,
                    "email": user.Email,
                    "username": user.Name,  # Name을 username으로 매핑
                    "full_name": user.Name,  # Name을 full_name으로도 매핑
                    "phone": None,  # 현재 Users 테이블에 phone 컬럼이 없음
                    "is_active": user.IsActive,
                    "group_id": user.GroupId,
                    "last_login_at": user.LastLoginAt.isoformat() if user.LastLoginAt else None,
                    "created_at": user.CreatedAt.isoformat() if user.CreatedAt else None,
                    "updated_at": user.UpdatedAt.isoformat() if user.UpdatedAt else None,
                }
                for user in users
            ],
            "total": total,
            "offset": offset,
            "count": count
        }
    except Exception as e:
        logger.error(f"Error getting users: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/admin/users/{user_id}")
async def get_user(user_id: int, db: Session = Depends(get_db)):
    """사용자 상세 조회"""
    try:
        user = db.query(User).filter(User.Id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
        
        return {
            "id": user.Id,
            "email": user.Email,
            "username": user.Name,
            "full_name": user.Name,
            "phone": None,
            "is_active": user.IsActive,
            "group_id": user.GroupId,
            "last_login_at": user.LastLoginAt.isoformat() if user.LastLoginAt else None,
            "created_at": user.CreatedAt.isoformat() if user.CreatedAt else None,
            "updated_at": user.UpdatedAt.isoformat() if user.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting user: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

class UpdateUserStatusRequest(BaseModel):
    is_active: bool

@app.put("/api/admin/users/{user_id}/status")
async def update_user_status(user_id: int, status_data: UpdateUserStatusRequest, db: Session = Depends(get_db)):
    """사용자 상태 변경"""
    try:
        user = db.query(User).filter(User.Id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
        
        user.IsActive = status_data.is_active
        user.UpdatedAt = datetime.now()
        db.commit()
        db.refresh(user)
        
        return {
            "id": user.Id,
            "email": user.Email,
            "username": user.Name,
            "full_name": user.Name,
            "phone": None,
            "is_active": user.IsActive,
            "group_id": user.GroupId,
            "last_login_at": user.LastLoginAt.isoformat() if user.LastLoginAt else None,
            "created_at": user.CreatedAt.isoformat() if user.CreatedAt else None,
            "updated_at": user.UpdatedAt.isoformat() if user.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating user status: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

class UpdateUserGroupRequest(BaseModel):
    group_id: Optional[int] = None  # None이면 미지정 그룹, 0도 미지정 그룹으로 처리

@app.put("/api/admin/users/{user_id}/group")
async def update_user_group_membership(user_id: int, group_data: UpdateUserGroupRequest, db: Session = Depends(get_db)):
    """사용자 그룹 변경"""
    try:
        user = db.query(User).filter(User.Id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
        
        # group_id가 None이거나 0이면 미지정 그룹 (NULL)
        if group_data.group_id is None or group_data.group_id == 0:
            user.GroupId = None
        else:
            # 그룹 존재 확인
            group = db.query(UserGroup).filter(UserGroup.Id == group_data.group_id).first()
            if not group:
                raise HTTPException(status_code=404, detail="사용자 그룹을 찾을 수 없습니다.")
            user.GroupId = group_data.group_id
        
        user.UpdatedAt = datetime.now()
        db.commit()
        db.refresh(user)
        
        return {
            "id": user.Id,
            "email": user.Email,
            "username": user.Name,
            "full_name": user.Name,
            "phone": None,
            "is_active": user.IsActive,
            "group_id": user.GroupId,
            "last_login_at": user.LastLoginAt.isoformat() if user.LastLoginAt else None,
            "created_at": user.CreatedAt.isoformat() if user.CreatedAt else None,
            "updated_at": user.UpdatedAt.isoformat() if user.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating user group: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 마켓플레이스 사이트 관리 ==========

class MarketplaceSiteCreate(BaseModel):
    marketplace_type: str
    marketplace_name: str
    base_url: str
    is_enabled: bool = True
    configuration: Optional[str] = None

class MarketplaceSiteUpdate(BaseModel):
    marketplace_type: Optional[str] = None
    marketplace_name: Optional[str] = None
    base_url: Optional[str] = None
    is_enabled: Optional[bool] = None
    configuration: Optional[str] = None

@app.get("/api/admin/marketplace-sites")
async def get_marketplace_sites(
    search_text: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """마켓플레이스 사이트 목록 조회"""
    try:
        query = db.query(MarketplaceSite)
        
        if search_text:
            search_pattern = f"%{search_text.lower()}%"
            query = query.filter(
                or_(
                    func.lower(MarketplaceSite.MarketplaceType).like(search_pattern),
                    func.lower(MarketplaceSite.MarketplaceName).like(search_pattern),
                    func.lower(MarketplaceSite.BaseUrl).like(search_pattern)
                )
            )
        
        sites = query.order_by(MarketplaceSite.CreatedAt.desc()).all()
        
        return {
            "items": [
                {
                    "id": site.Id,
                    "marketplace_type": site.MarketplaceType,
                    "marketplace_name": site.MarketplaceName,
                    "base_url": site.BaseUrl,
                    "is_enabled": site.IsEnabled,
                    "configuration": site.Configuration,
                    "created_at": site.CreatedAt.isoformat() if site.CreatedAt else None,
                    "updated_at": site.UpdatedAt.isoformat() if site.UpdatedAt else None,
                }
                for site in sites
            ],
            "total": len(sites)
        }
    except Exception as e:
        logger.error(f"Error getting marketplace sites: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/admin/marketplace-sites/{site_id}")
async def get_marketplace_site(site_id: int, db: Session = Depends(get_db)):
    """마켓플레이스 사이트 상세 조회"""
    try:
        site = db.query(MarketplaceSite).filter(MarketplaceSite.Id == site_id).first()
        if not site:
            raise HTTPException(status_code=404, detail="마켓플레이스 사이트를 찾을 수 없습니다.")
        
        return {
            "id": site.Id,
            "marketplace_type": site.MarketplaceType,
            "marketplace_name": site.MarketplaceName,
            "base_url": site.BaseUrl,
            "is_enabled": site.IsEnabled,
            "configuration": site.Configuration,
            "created_at": site.CreatedAt.isoformat() if site.CreatedAt else None,
            "updated_at": site.UpdatedAt.isoformat() if site.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting marketplace site: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/admin/marketplace-sites")
async def create_marketplace_site(site_data: MarketplaceSiteCreate, db: Session = Depends(get_db)):
    """마켓플레이스 사이트 생성"""
    try:
        # 중복 체크
        existing = db.query(MarketplaceSite).filter(
            MarketplaceSite.MarketplaceType == site_data.marketplace_type
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="이미 존재하는 마켓플레이스 타입입니다.")
        
        site = MarketplaceSite(
            MarketplaceType=site_data.marketplace_type,
            MarketplaceName=site_data.marketplace_name,
            BaseUrl=site_data.base_url,
            IsEnabled=site_data.is_enabled,
            Configuration=site_data.configuration
        )
        
        db.add(site)
        db.commit()
        db.refresh(site)
        
        return {
            "id": site.Id,
            "marketplace_type": site.MarketplaceType,
            "marketplace_name": site.MarketplaceName,
            "base_url": site.BaseUrl,
            "is_enabled": site.IsEnabled,
            "configuration": site.Configuration,
            "created_at": site.CreatedAt.isoformat() if site.CreatedAt else None,
            "updated_at": site.UpdatedAt.isoformat() if site.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating marketplace site: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/admin/marketplace-sites/{site_id}")
async def update_marketplace_site(site_id: int, site_data: MarketplaceSiteUpdate, db: Session = Depends(get_db)):
    """마켓플레이스 사이트 수정"""
    try:
        site = db.query(MarketplaceSite).filter(MarketplaceSite.Id == site_id).first()
        if not site:
            raise HTTPException(status_code=404, detail="마켓플레이스 사이트를 찾을 수 없습니다.")
        
        # 타입 변경 시 중복 체크
        if site_data.marketplace_type and site_data.marketplace_type != site.MarketplaceType:
            existing = db.query(MarketplaceSite).filter(
                MarketplaceSite.MarketplaceType == site_data.marketplace_type,
                MarketplaceSite.Id != site_id
            ).first()
            if existing:
                raise HTTPException(status_code=400, detail="이미 존재하는 마켓플레이스 타입입니다.")
        
        if site_data.marketplace_type is not None:
            site.MarketplaceType = site_data.marketplace_type
        if site_data.marketplace_name is not None:
            site.MarketplaceName = site_data.marketplace_name
        if site_data.base_url is not None:
            site.BaseUrl = site_data.base_url
        if site_data.is_enabled is not None:
            site.IsEnabled = site_data.is_enabled
        if site_data.configuration is not None:
            site.Configuration = site_data.configuration
        
        site.UpdatedAt = datetime.now()
        
        db.commit()
        db.refresh(site)
        
        return {
            "id": site.Id,
            "marketplace_type": site.MarketplaceType,
            "marketplace_name": site.MarketplaceName,
            "base_url": site.BaseUrl,
            "is_enabled": site.IsEnabled,
            "configuration": site.Configuration,
            "created_at": site.CreatedAt.isoformat() if site.CreatedAt else None,
            "updated_at": site.UpdatedAt.isoformat() if site.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating marketplace site: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/admin/marketplace-sites/{site_id}")
async def delete_marketplace_site(site_id: int, db: Session = Depends(get_db)):
    """마켓플레이스 사이트 삭제"""
    try:
        site = db.query(MarketplaceSite).filter(MarketplaceSite.Id == site_id).first()
        if not site:
            raise HTTPException(status_code=404, detail="마켓플레이스 사이트를 찾을 수 없습니다.")
        
        # 사용자 설정이 있는지 확인
        from models import UserMarketplaceSetting
        user_setting_count = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.MarketplaceSiteId == site_id
        ).count()
        if user_setting_count > 0:
            raise HTTPException(
                status_code=400, 
                detail=f"해당 마켓플레이스에 연결된 사용자 설정이 {user_setting_count}개 있습니다. 먼저 사용자 설정을 삭제해주세요."
            )
        
        db.delete(site)
        db.commit()
        
        return {"message": "마켓플레이스 사이트가 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting marketplace site: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 크롤링 사이트 관리 ==========

class CrawlingSiteCreate(BaseModel):
    site_type: str
    site_name: str
    base_url: str
    is_enabled: bool = True
    configuration: Optional[str] = None
    request_delay_ms: int = 1000

class CrawlingSiteUpdate(BaseModel):
    site_type: Optional[str] = None
    site_name: Optional[str] = None
    base_url: Optional[str] = None
    is_enabled: Optional[bool] = None
    configuration: Optional[str] = None
    request_delay_ms: Optional[int] = None

@app.get("/api/admin/crawling-sites")
async def get_crawling_sites(
    search_text: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """크롤링 사이트 목록 조회"""
    try:
        query = db.query(CrawlingSite)
        
        if search_text:
            search_pattern = f"%{search_text.lower()}%"
            query = query.filter(
                or_(
                    func.lower(CrawlingSite.SiteType).like(search_pattern),
                    func.lower(CrawlingSite.SiteName).like(search_pattern),
                    func.lower(CrawlingSite.BaseUrl).like(search_pattern)
                )
            )
        
        sites = query.order_by(CrawlingSite.CreatedAt.desc()).all()
        
        return {
            "items": [
                {
                    "id": site.Id,
                    "site_type": site.SiteType,
                    "site_name": site.SiteName,
                    "base_url": site.BaseUrl,
                    "is_enabled": site.IsEnabled,
                    "configuration": site.Configuration,
                    "request_delay_ms": site.RequestDelayMs,
                    "last_crawled_at": site.LastCrawledAt.isoformat() if site.LastCrawledAt else None,
                    "created_at": site.CreatedAt.isoformat() if site.CreatedAt else None,
                    "updated_at": site.UpdatedAt.isoformat() if site.UpdatedAt else None,
                }
                for site in sites
            ],
            "total": len(sites)
        }
    except Exception as e:
        logger.error(f"Error getting crawling sites: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/admin/crawling-sites/{site_id}")
async def get_crawling_site(site_id: int, db: Session = Depends(get_db)):
    """크롤링 사이트 상세 조회"""
    try:
        site = db.query(CrawlingSite).filter(CrawlingSite.Id == site_id).first()
        if not site:
            raise HTTPException(status_code=404, detail="크롤링 사이트를 찾을 수 없습니다.")
        
        return {
            "id": site.Id,
            "site_type": site.SiteType,
            "site_name": site.SiteName,
            "base_url": site.BaseUrl,
            "is_enabled": site.IsEnabled,
            "configuration": site.Configuration,
            "request_delay_ms": site.RequestDelayMs,
            "last_crawled_at": site.LastCrawledAt.isoformat() if site.LastCrawledAt else None,
            "created_at": site.CreatedAt.isoformat() if site.CreatedAt else None,
            "updated_at": site.UpdatedAt.isoformat() if site.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting crawling site: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/admin/crawling-sites")
async def create_crawling_site(site_data: CrawlingSiteCreate, db: Session = Depends(get_db)):
    """크롤링 사이트 생성"""
    try:
        # 중복 체크
        existing = db.query(CrawlingSite).filter(
            CrawlingSite.SiteType == site_data.site_type
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="이미 존재하는 크롤링 사이트 타입입니다.")
        
        site = CrawlingSite(
            SiteType=site_data.site_type,
            SiteName=site_data.site_name,
            BaseUrl=site_data.base_url,
            IsEnabled=site_data.is_enabled,
            Configuration=site_data.configuration,
            RequestDelayMs=site_data.request_delay_ms
        )
        
        db.add(site)
        db.commit()
        db.refresh(site)
        
        return {
            "id": site.Id,
            "site_type": site.SiteType,
            "site_name": site.SiteName,
            "base_url": site.BaseUrl,
            "is_enabled": site.IsEnabled,
            "configuration": site.Configuration,
            "request_delay_ms": site.RequestDelayMs,
            "last_crawled_at": site.LastCrawledAt.isoformat() if site.LastCrawledAt else None,
            "created_at": site.CreatedAt.isoformat() if site.CreatedAt else None,
            "updated_at": site.UpdatedAt.isoformat() if site.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating crawling site: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/admin/crawling-sites/{site_id}")
async def update_crawling_site(site_id: int, site_data: CrawlingSiteUpdate, db: Session = Depends(get_db)):
    """크롤링 사이트 수정"""
    try:
        site = db.query(CrawlingSite).filter(CrawlingSite.Id == site_id).first()
        if not site:
            raise HTTPException(status_code=404, detail="크롤링 사이트를 찾을 수 없습니다.")
        
        # 타입 변경 시 중복 체크
        if site_data.site_type and site_data.site_type != site.SiteType:
            existing = db.query(CrawlingSite).filter(
                CrawlingSite.SiteType == site_data.site_type,
                CrawlingSite.Id != site_id
            ).first()
            if existing:
                raise HTTPException(status_code=400, detail="이미 존재하는 크롤링 사이트 타입입니다.")
        
        if site_data.site_type is not None:
            site.SiteType = site_data.site_type
        if site_data.site_name is not None:
            site.SiteName = site_data.site_name
        if site_data.base_url is not None:
            site.BaseUrl = site_data.base_url
        if site_data.is_enabled is not None:
            site.IsEnabled = site_data.is_enabled
        if site_data.configuration is not None:
            site.Configuration = site_data.configuration
        if site_data.request_delay_ms is not None:
            site.RequestDelayMs = site_data.request_delay_ms
        
        site.UpdatedAt = datetime.now()
        
        db.commit()
        db.refresh(site)
        
        return {
            "id": site.Id,
            "site_type": site.SiteType,
            "site_name": site.SiteName,
            "base_url": site.BaseUrl,
            "is_enabled": site.IsEnabled,
            "configuration": site.Configuration,
            "request_delay_ms": site.RequestDelayMs,
            "last_crawled_at": site.LastCrawledAt.isoformat() if site.LastCrawledAt else None,
            "created_at": site.CreatedAt.isoformat() if site.CreatedAt else None,
            "updated_at": site.UpdatedAt.isoformat() if site.UpdatedAt else None,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating crawling site: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/admin/crawling-sites/{site_id}")
async def delete_crawling_site(site_id: int, db: Session = Depends(get_db)):
    """크롤링 사이트 삭제"""
    try:
        site = db.query(CrawlingSite).filter(CrawlingSite.Id == site_id).first()
        if not site:
            raise HTTPException(status_code=404, detail="크롤링 사이트를 찾을 수 없습니다.")
        
        # 크롤링된 상품이 있는지 확인
        product_count = db.query(CrawledProduct).filter(
            CrawledProduct.SourceSiteId == site_id
        ).count()
        if product_count > 0:
            raise HTTPException(
                status_code=400, 
                detail=f"해당 크롤링 사이트에서 크롤링된 상품이 {product_count}개 있습니다. 먼저 상품을 삭제해주세요."
            )
        
        db.delete(site)
        db.commit()
        
        return {"message": "크롤링 사이트가 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting crawling site: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 판매자 대시보드 ==========

@app.get("/api/sellers/dashboard")
async def get_seller_dashboard(
    marketplace_site_id: Optional[int] = Query(None),
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """판매자 대시보드 데이터 조회"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        # 사용자가 활성화한 마켓플레이스 목록 조회 (조인으로 MarketplaceSite 정보 포함)
        from sqlalchemy.orm import joinedload
        user_marketplace_settings = db.query(UserMarketplaceSetting).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(
            UserMarketplaceSetting.UserId == current_user.Id,
            UserMarketplaceSetting.IsEnabled == True
        ).all()
        
        # 선택된 마켓플레이스 또는 첫 번째 활성화된 마켓플레이스
        selected_marketplace = None
        if marketplace_site_id:
            # marketplace_site_id는 MarketplaceSite의 Id
            selected_marketplace = db.query(UserMarketplaceSetting).options(
                joinedload(UserMarketplaceSetting.MarketplaceSite)
            ).filter(
                UserMarketplaceSetting.MarketplaceSiteId == marketplace_site_id,
                UserMarketplaceSetting.UserId == current_user.Id,
                UserMarketplaceSetting.IsEnabled == True
            ).first()
        elif user_marketplace_settings:
            selected_marketplace = user_marketplace_settings[0]
        
        # 상품 통계 (크롤링된 상품 기준)
        total_products = db.query(CrawledProduct).count()
        active_products = db.query(CrawledProduct).filter(
            CrawledProduct.StockQuantity > 0
        ).count() if hasattr(CrawledProduct, 'StockQuantity') else total_products
        
        # 오늘 추가된 상품 수
        today_start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        today_end = datetime.now().replace(hour=23, minute=59, second=59, microsecond=999999)
        today_added = db.query(CrawledProduct).filter(
            CrawledProduct.CreatedAt >= today_start,
            CrawledProduct.CreatedAt <= today_end
        ).count()
        
        # 자동 관리 중인 상품 수 (현재는 전체 상품 수로 계산, 추후 실제 자동화 설정된 상품만 카운트)
        managed_products_count = total_products
        
        # 요금제 정보 (임시 - 추후 User 테이블에 SubscriptionPlan 컬럼 추가 필요)
        max_products = 200  # 기본값
        base_price = 50000  # 기본 요금
        price_per_product = 500  # 상품당 추가 요금
        
        # 이번 달 예상 요금 계산
        additional_products = max(0, managed_products_count - max_products)
        estimated_monthly_fee = base_price + (additional_products * price_per_product)
        
        # 자동화 상태 (임시 - 추후 실제 자동화 작업 상태 확인)
        automation_status = "normal"
        automation_message = "정상 운영 중"
        error_count = 0
        
        # 최근 30일 상품 수 추이
        product_count_trend = []
        for i in range(30, -1, -1):
            target_date = datetime.now().date() - timedelta(days=i)
            # 해당 날짜의 끝 시간까지 (23:59:59.999999)
            target_datetime = datetime.combine(target_date, datetime.max.time().replace(microsecond=999999))
            count = db.query(CrawledProduct).filter(
                CrawledProduct.CreatedAt <= target_datetime
            ).count()
            product_count_trend.append({
                "date": target_date.isoformat(),
                "count": count
            })
        
        # 월별 비용 추이 (임시 데이터)
        monthly_cost_trend = []
        for i in range(6, -1, -1):
            month_date = datetime.now() - timedelta(days=30 * i)
            monthly_cost_trend.append({
                "month": month_date.strftime("%Y-%m"),
                "cost": estimated_monthly_fee
            })
        
        # 최근 자동화 로그 (임시 - 추후 실제 로그 테이블에서 조회)
        recent_automation_logs = []
        
        # 알림 (임시)
        alerts = []
        
        # 연동 채널 상태
        integration_statuses = []
        for setting in user_marketplace_settings:
            integration_statuses.append({
                "marketplace_id": setting.MarketplaceSite.Id,
                "marketplace_name": setting.MarketplaceSite.MarketplaceName,
                "marketplace_type": setting.MarketplaceSite.MarketplaceType,
                "status": "connected" if setting.IsEnabled else "disconnected",
                "last_sync_time": setting.LastRegisteredAt.isoformat() if setting.LastRegisteredAt else None,
                "supplier_api_status": "connected" if setting.AccessToken else "disconnected"
            })
        
        # SaaS 드롭시핑 대시보드 데이터 구조
        dashboard_data = {
            "success": True,
            "data": {
                "selected_marketplace": {
                    "id": selected_marketplace.MarketplaceSite.Id if selected_marketplace else None,
                    "name": selected_marketplace.MarketplaceSite.MarketplaceName if selected_marketplace else None,
                    "type": selected_marketplace.MarketplaceSite.MarketplaceType if selected_marketplace else None,
                    "status": "connected" if selected_marketplace and selected_marketplace.IsEnabled else "disconnected",
                    "last_sync_time": selected_marketplace.LastRegisteredAt.isoformat() if selected_marketplace and selected_marketplace.LastRegisteredAt else None,
                } if selected_marketplace else None,
                "available_marketplaces": [
                    {
                        "id": setting.MarketplaceSite.Id,
                        "name": setting.MarketplaceSite.MarketplaceName,
                        "type": setting.MarketplaceSite.MarketplaceType,
                        "status": "connected" if setting.IsEnabled else "disconnected",
                        "last_sync_time": setting.LastRegisteredAt.isoformat() if setting.LastRegisteredAt else None,
                    }
                    for setting in user_marketplace_settings
                ],
                "kpi_summary": {
                    "current_plan": {
                        "plan_name": "Starter",  # 추후 User 테이블에서 조회
                        "max_products": max_products,
                        "base_price": base_price,
                        "price_per_product": price_per_product,
                    },
                    "managed_products_count": managed_products_count,
                    "max_products": max_products,
                    "estimated_monthly_fee": estimated_monthly_fee,
                    "automation_status": {
                        "status": automation_status,
                        "message": automation_message,
                        "error_count": error_count,
                    },
                },
                "product_management_status": {
                    "total_managed_products": total_products,
                    "active_products": active_products,
                    "inactive_products": total_products - active_products,
                    "today_added_products": today_added,
                    "scheduled_removal_products": 0,  # 추후 구현
                },
                "automation_features": {
                    "price_automation_count": int(managed_products_count * 0.8),  # 임시: 80%
                    "inventory_automation_count": int(managed_products_count * 0.9),  # 임시: 90%
                    "order_automation_count": int(managed_products_count * 0.7),  # 임시: 70%
                },
                "billing_details": {
                    "base_fee": base_price,
                    "additional_products_fee": additional_products * price_per_product,
                    "overage_fee": 0,
                    "discount_amount": 0,
                    "promotion_discount": 0,
                    "monthly_total": estimated_monthly_fee,
                    "next_billing_date": (datetime.now().replace(day=1) + timedelta(days=32)).replace(day=1).isoformat(),
                },
                "product_count_trend": product_count_trend,
                "monthly_cost_trend": monthly_cost_trend,
                "order_summary": {
                    "today_orders": 0,  # 추후 주문 테이블에서 조회
                    "monthly_orders": 0,
                    "auto_processed_orders_ratio": 0,
                    "total_revenue": 0,
                    "estimated_time_saved": 0,
                },
                "recent_automation_logs": recent_automation_logs,
                "alerts": alerts,
                "integration_statuses": integration_statuses,
                "last_updated": datetime.now().isoformat(),
            }
        }
        
        return dashboard_data
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting seller dashboard: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 사용자별 마켓플레이스 설정 관리 (API 키 관리) ==========

class MarketplaceSettingCreate(BaseModel):
    marketplace_site_id: int
    is_enabled: bool = True
    api_key: Optional[str] = None
    api_secret: Optional[str] = None
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None
    token_expires_at: Optional[str] = None
    user_configuration: Optional[str] = None

class MarketplaceSettingUpdate(BaseModel):
    is_enabled: Optional[bool] = None
    api_key: Optional[str] = None
    api_secret: Optional[str] = None
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None
    token_expires_at: Optional[str] = None
    user_configuration: Optional[str] = None

@app.get("/api/sellers/marketplace-settings")
async def get_user_marketplace_settings(
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """사용자의 마켓플레이스 설정 목록 조회"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        from sqlalchemy.orm import joinedload
        settings = db.query(UserMarketplaceSetting).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(
            UserMarketplaceSetting.UserId == current_user.Id
        ).all()
        
        return {
            "success": True,
            "data": [
                {
                    "id": setting.Id,
                    "marketplace_site_id": setting.MarketplaceSiteId,
                    "marketplace_name": setting.MarketplaceSite.MarketplaceName,
                    "marketplace_type": setting.MarketplaceSite.MarketplaceType,
                    "is_enabled": setting.IsEnabled,
                    "api_key": setting.ApiKey if setting.ApiKey else None,
                    "api_secret": setting.ApiSecret if setting.ApiSecret is not None else None,
                    "has_api_key": bool(setting.ApiKey),
                    "has_api_secret": bool(setting.ApiSecret),
                    "has_access_token": bool(setting.AccessToken),
                    "token_expires_at": setting.TokenExpiresAt.isoformat() if setting.TokenExpiresAt else None,
                    "last_registered_at": setting.LastRegisteredAt.isoformat() if setting.LastRegisteredAt else None,
                    "created_at": setting.CreatedAt.isoformat() if setting.CreatedAt else None,
                    "updated_at": setting.UpdatedAt.isoformat() if setting.UpdatedAt else None,
                }
                for setting in settings
            ]
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting user marketplace settings: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/sellers/marketplace-settings/{setting_id}")
async def get_user_marketplace_setting(
    setting_id: int,
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """사용자의 특정 마켓플레이스 설정 조회"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        from sqlalchemy.orm import joinedload
        setting = db.query(UserMarketplaceSetting).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(
            UserMarketplaceSetting.Id == setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not setting:
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        return {
            "success": True,
            "data": {
                "id": setting.Id,
                "marketplace_site_id": setting.MarketplaceSiteId,
                "marketplace_name": setting.MarketplaceSite.MarketplaceName,
                "marketplace_type": setting.MarketplaceSite.MarketplaceType,
                "is_enabled": setting.IsEnabled,
                "api_key": setting.ApiKey if setting.ApiKey else None,
                "api_secret": setting.ApiSecret if setting.ApiSecret is not None else None,
                "has_api_secret": bool(setting.ApiSecret),
                "access_token": None,  # 보안상 반환하지 않음
                "has_access_token": bool(setting.AccessToken),
                "refresh_token": None,  # 보안상 반환하지 않음
                "has_refresh_token": bool(setting.RefreshToken),
                "token_expires_at": setting.TokenExpiresAt.isoformat() if setting.TokenExpiresAt else None,
                "last_registered_at": setting.LastRegisteredAt.isoformat() if setting.LastRegisteredAt else None,
                "user_configuration": setting.UserConfiguration,
                "created_at": setting.CreatedAt.isoformat() if setting.CreatedAt else None,
                "updated_at": setting.UpdatedAt.isoformat() if setting.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting user marketplace setting: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/sellers/marketplace-settings")
async def create_user_marketplace_setting(
    setting_data: MarketplaceSettingCreate,
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """사용자의 마켓플레이스 설정 생성"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        # 마켓플레이스 사이트 존재 확인
        marketplace_site = db.query(MarketplaceSite).filter(
            MarketplaceSite.Id == setting_data.marketplace_site_id
        ).first()
        if not marketplace_site:
            raise HTTPException(status_code=404, detail="마켓플레이스 사이트를 찾을 수 없습니다.")
        
        # 중복 확인
        existing = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.UserId == current_user.Id,
            UserMarketplaceSetting.MarketplaceSiteId == setting_data.marketplace_site_id
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="이미 등록된 마켓플레이스 설정입니다.")
        
        # 토큰 만료 시간 파싱
        token_expires_at = None
        if setting_data.token_expires_at:
            try:
                token_expires_at = datetime.fromisoformat(setting_data.token_expires_at.replace('Z', '+00:00'))
            except:
                pass
        
        setting = UserMarketplaceSetting(
            UserId=current_user.Id,
            MarketplaceSiteId=setting_data.marketplace_site_id,
            IsEnabled=setting_data.is_enabled,
            ApiKey=setting_data.api_key,
            ApiSecret=setting_data.api_secret,
            AccessToken=setting_data.access_token,
            RefreshToken=setting_data.refresh_token,
            TokenExpiresAt=token_expires_at,
            UserConfiguration=setting_data.user_configuration,
            CreatedAt=datetime.now(),
            UpdatedAt=datetime.now()
        )
        
        db.add(setting)
        db.commit()
        db.refresh(setting)
        
        return {
            "success": True,
            "data": {
                "id": setting.Id,
                "marketplace_site_id": setting.MarketplaceSiteId,
                "marketplace_name": marketplace_site.MarketplaceName,
                "is_enabled": setting.IsEnabled,
                "created_at": setting.CreatedAt.isoformat(),
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating user marketplace setting: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/sellers/marketplace-settings/{setting_id}")
async def update_user_marketplace_setting(
    setting_id: int,
    setting_data: MarketplaceSettingUpdate,
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """사용자의 마켓플레이스 설정 업데이트"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        setting = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.Id == setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not setting:
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        # 업데이트할 필드만 변경
        if setting_data.is_enabled is not None:
            setting.IsEnabled = setting_data.is_enabled
        if setting_data.api_key is not None:
            setting.ApiKey = setting_data.api_key
        if setting_data.api_secret is not None:
            setting.ApiSecret = setting_data.api_secret
        if setting_data.access_token is not None:
            setting.AccessToken = setting_data.access_token
        if setting_data.refresh_token is not None:
            setting.RefreshToken = setting_data.refresh_token
        if setting_data.token_expires_at is not None:
            try:
                setting.TokenExpiresAt = datetime.fromisoformat(setting_data.token_expires_at.replace('Z', '+00:00'))
            except:
                pass
        if setting_data.user_configuration is not None:
            setting.UserConfiguration = setting_data.user_configuration
        
        setting.UpdatedAt = datetime.now()
        
        db.commit()
        db.refresh(setting)
        
        from sqlalchemy.orm import joinedload
        db.refresh(setting)
        setting = db.query(UserMarketplaceSetting).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(UserMarketplaceSetting.Id == setting_id).first()
        
        return {
            "success": True,
            "data": {
                "id": setting.Id,
                "marketplace_site_id": setting.MarketplaceSiteId,
                "marketplace_name": setting.MarketplaceSite.MarketplaceName,
                "is_enabled": setting.IsEnabled,
                "has_api_key": bool(setting.ApiKey),
                "has_api_secret": bool(setting.ApiSecret),
                "has_access_token": bool(setting.AccessToken),
                "updated_at": setting.UpdatedAt.isoformat(),
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating user marketplace setting: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/sellers/marketplace-settings/{setting_id}")
async def delete_user_marketplace_setting(
    setting_id: int,
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """사용자의 마켓플레이스 설정 삭제"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        setting = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.Id == setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not setting:
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        db.delete(setting)
        db.commit()
        
        return {"success": True, "message": "마켓플레이스 설정이 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting user marketplace setting: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 크롤링 작업 ==========

class StartCrawlingRequest(BaseModel):
    site_type: str = "domaekkuk"
    job_type: str = "ProductList"
    tasktype: Optional[str] = None  # AS_Schedulers.Type 값
    parameters: dict = {}
    started_at: Optional[str] = None  # 크롤링 시작 시간 (ISO format)

@app.post("/api/crawling/start")
async def start_crawling_job(request: StartCrawlingRequest, db: Session = Depends(get_db)):
    """크롤링 작업 시작"""
    try:
        # 사이트 정보 가져오기 또는 생성
        site = db.query(CrawlingSite).filter(
            CrawlingSite.SiteType == request.site_type
        ).first()
        
        if not site:
            site = CrawlingSite(
                SiteType=request.site_type,
                SiteName=request.site_type,
                BaseUrl=f"https://www.{request.site_type}.com",
                IsEnabled=True,
                RequestDelayMs=1000
            )
            db.add(site)
            db.commit()
            db.refresh(site)
        
        # 크롤링 작업 생성
        # started_at이 전달되면 사용, 없으면 현재 시간
        started_at = datetime.fromisoformat(request.started_at) if request.started_at else datetime.now()
        
        job = CrawlingJob(
            Tasktype=request.tasktype,  # AS_Schedulers.Type 값 입력
            SiteType=request.site_type,
            JobType=request.job_type,
            Status="Running",
            Parameters=str(request.parameters),
            StartedAt=started_at
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        
        return {
            "success": True,
            "job_id": job.Id,
            "site_id": site.Id,
            "message": "크롤링 작업이 시작되었습니다."
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

class SaveCrawledProductsRequest(BaseModel):
    job_id: int
    site_type: str = "domaekkuk"
    products: List[dict]
    completed_at: Optional[str] = None  # 크롤링 완료 시간 (ISO format)
    error_log: Optional[str] = None  # 실패 로그 메시지

@app.post("/api/crawling/save")
async def save_crawled_products(request: SaveCrawledProductsRequest, db: Session = Depends(get_db)):
    """크롤링된 상품 데이터 저장"""
    try:
        job = db.query(CrawlingJob).filter(CrawlingJob.Id == request.job_id).first()
        if not job:
            raise HTTPException(status_code=404, detail=f"작업 ID {request.job_id}를 찾을 수 없습니다.")
        
        site = db.query(CrawlingSite).filter(
            CrawlingSite.SiteType == request.site_type
        ).first()
        if not site:
            raise HTTPException(status_code=404, detail=f"사이트 타입 {request.site_type}를 찾을 수 없습니다.")
        
        # products가 비어있고 error_log가 있으면 실패 처리
        if not request.products and request.error_log:
            job.Status = "Failed"
            job.TotalItems = 0
            job.ProcessedItems = 0
            job.SuccessCount = 0
            job.FailCount = 0
            job.ErrorLog = request.error_log
            if request.completed_at:
                job.CompletedAt = datetime.fromisoformat(request.completed_at)
            else:
                job.CompletedAt = datetime.now()
            db.commit()
            
            return {
                "success": True,
                "job_id": request.job_id,
                "total_items": 0,
                "success_count": 0,
                "fail_count": 0,
                "message": "크롤링 실패: 상품 수집 실패"
            }
        
        result = await product_service.save_crawled_products(
            db=db,
            job=job,
            site=site,
            products=request.products
        )
        
        # completed_at이 전달되면 사용 (크롤링 실제 완료 시간)
        if request.completed_at:
            job.CompletedAt = datetime.fromisoformat(request.completed_at)
            db.commit()
        
        return {
            "success": True,
            "job_id": request.job_id,
            "total_items": result["total_items"],
            "success_count": result["success_count"],
            "fail_count": result["fail_count"],
            "message": f"총 {result['total_items']}개 중 {result['success_count']}개 저장 완료"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/crawling/fail")
async def fail_crawling_job(job_id: int, error: str, db: Session = Depends(get_db)):
    """크롤링 작업 실패 처리"""
    try:
        job = db.query(CrawlingJob).filter(CrawlingJob.Id == job_id).first()
        if job:
            job.Status = "Failed"
            job.ErrorLog = error
            job.CompletedAt = datetime.now()
            db.commit()
        
        return {"success": True, "message": "작업 실패 상태로 업데이트되었습니다."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/crawling/existing-product-ids")
async def get_existing_product_ids(
    site_type: str = Query("domaekkuk"),
    db: Session = Depends(get_db)
):
    """기존 상품 ID 목록 조회 (크롤링 최적화용)"""
    try:
        site = db.query(CrawlingSite).filter(
            CrawlingSite.SiteType == site_type
        ).first()
        if not site:
            return {
                "success": True,
                "product_ids": [],
                "count": 0
            }
        
        existing_products = db.query(CrawledProduct.SourceProductId).filter(
            CrawledProduct.SourceSiteId == site.Id
        ).all()
        
        product_ids = {product_id[0] for product_id in existing_products if product_id[0]}
        
        return {
            "success": True,
            "product_ids": list(product_ids),
            "count": len(product_ids)
        }
    except Exception as e:
        logger.error(f"Error getting existing product IDs: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 상품 조회 ==========

def _check_price_variation(option_info_str: str, base_price: float) -> bool:
    """옵션에 따라 가격이 다른지 확인"""
    if not option_info_str:
        return False
    
    try:
        import json
        option_info = json.loads(option_info_str) if isinstance(option_info_str, str) else option_info_str
        
        if isinstance(option_info, list):
            prices = []
            for opt in option_info:
                if isinstance(opt, dict):
                    price = opt.get("price") or opt.get("Price")
                    if price:
                        try:
                            prices.append(float(price))
                        except (ValueError, TypeError):
                            pass
            
            if len(prices) > 0:
                # 가격이 하나라도 다르면 변동 있음
                unique_prices = set(prices)
                return len(unique_prices) > 1 or (len(unique_prices) == 1 and prices[0] != base_price)
        
        return False
    except (json.JSONDecodeError, TypeError, AttributeError):
        return False

@app.get("/api/products")
async def get_products(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = None,
    category: Optional[str] = None,
    site_name: Optional[str] = None,
    sort_by: str = Query("CrawledAt", regex="^(CrawledAt|CreatedAt|ProductName|Price|Category)$"),
    sort_order: str = Query("desc", regex="^(asc|desc)$"),
    db: Session = Depends(get_db)
):
    """상품 목록 조회"""
    try:
        # AS_Products와 AS_CrawlingSites LEFT JOIN
        query = db.query(CrawledProduct, CrawlingSite).outerjoin(
            CrawlingSite, CrawledProduct.SourceSiteId == CrawlingSite.Id
        )
        
        # 검색 필터
        if search:
            from sqlalchemy import or_
            query = query.filter(
                or_(
                    CrawledProduct.ProductName.contains(search),
                    CrawledProduct.Origin.contains(search),
                    CrawledProduct.Category.contains(search)
                )
            )
        
        # 카테고리 필터
        if category:
            query = query.filter(CrawledProduct.Category == category)
        
        # 사이트명 필터
        if site_name:
            query = query.filter(CrawlingSite.SiteName.contains(site_name))
        
        # 정렬
        if sort_by == "CrawledAt":
            order_by = CrawledProduct.CrawledAt
        elif sort_by == "CreatedAt":
            order_by = CrawledProduct.CreatedAt
        elif sort_by == "ProductName":
            order_by = CrawledProduct.ProductName
        elif sort_by == "Category":
            order_by = CrawledProduct.Category
        else:
            order_by = CrawledProduct.Price
        
        if sort_order == "desc":
            query = query.order_by(order_by.desc())
        else:
            query = query.order_by(order_by.asc())
        
        # 전체 개수
        total_count = query.count()
        
        # 페이징
        results = query.offset((page - 1) * page_size).limit(page_size).all()
        
        items = []
        for product, site in results:
            base_price = float(product.Price) if product.Price else 0
            has_price_variation = _check_price_variation(product.OptionInfo, base_price)
            
            items.append({
                "id": product.Id,
                "site_name": site.SiteName if site else None,  # 구분: AS_CrawlingSites.SiteName
                "category": product.Category,  # 카테고리: AS_Products.Category
                "product_name": product.ProductName,  # 상품명: AS_Products.ProductName
                "price": "옵션에 따른 금액변동" if has_price_variation else float(base_price),  # 가격: AS_Products.Price
                "option_info": product.OptionInfo,  # 옵션(재고): AS_Products.OptionInfo
                "crawled_at": product.CrawledAt.isoformat() if product.CrawledAt else None,  # 데이터 수집일: AS_Products.CrawledAt
                "created_at": product.CreatedAt.isoformat() if product.CreatedAt else None,  # 등록일: AS_Products.CreatedAt
                # 추가 정보 (필요시)
                "product_url": product.ProductUrl,
                "product_image_url": product.ProductImageUrl,
                "stock_quantity": product.StockQuantity,
                "purchase_quantity": product.PurchaseQuantity,  # 최소수량: AS_Products.PurchaseQuantity
                "origin": product.Origin
            })
        
        return {
            "success": True,
            "data": {
                "items": items,
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size
            }
        }
    except Exception as e:
        logger.error(f"Error getting products: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/products/{product_id}")
async def get_product(product_id: int, db: Session = Depends(get_db)):
    """상품 상세 조회"""
    try:
        product = db.query(CrawledProduct).filter(CrawledProduct.Id == product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail="상품을 찾을 수 없습니다.")
        
        return {
            "success": True,
            "data": {
                "id": product.Id,
                "product_name": product.ProductName,
                "price": float(product.Price),
                "product_url": product.ProductUrl,
                "image_urls": product.ImageUrls,
                "purchase_quantity": product.PurchaseQuantity,
                "stock_quantity": product.StockQuantity,
                "origin": product.Origin,
                "category": product.Category,
                "option_info": product.OptionInfo,
                "delivery_info": product.DeliveryInfo,
                "product_info": product.ProductInfo,
                "product_notice": product.ProductNotice,
                "trade_condition": product.TradeCondition,
                "supplier_info": product.SupplierInfo,
                "return_exchange_info": product.ReturnExchangeInfo,
                "detail_image_usage_allowed": product.DetailImageUsageAllowed,
                "crawled_at": product.CrawledAt.isoformat(),
                "site": {
                    "id": product.SourceSite.Id if product.SourceSite else None,
                    "name": product.SourceSite.SiteName if product.SourceSite else None,
                    "type": product.SourceSite.SiteType if product.SourceSite else None
                }
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ========== 크롤링 작업 조회 ==========

@app.get("/api/jobs")
async def get_jobs(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """크롤링 작업 목록 조회"""
    try:
        query = db.query(CrawlingJob)
        
        if status:
            query = query.filter(CrawlingJob.Status == status)
        
        query = query.order_by(CrawlingJob.StartedAt.desc())
        
        total_count = query.count()
        jobs = query.offset((page - 1) * page_size).limit(page_size).all()
        
        return {
            "success": True,
            "data": {
                "items": [
                    {
                        "id": j.Id,
                        "site_type": j.SiteType,
                        "job_type": j.JobType,
                        "status": j.Status,
                        "total_items": j.TotalItems,
                        "processed_items": j.ProcessedItems,
                        "success_count": j.SuccessCount,
                        "fail_count": j.FailCount,
                        "started_at": j.StartedAt.isoformat() if j.StartedAt else None,
                        "completed_at": j.CompletedAt.isoformat() if j.CompletedAt else None,
                        "error_log": j.ErrorLog
                    }
                    for j in jobs
                ],
                "total_count": total_count,
                "page": page,
                "page_size": page_size
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ========== 크롤링 로그 조회 ==========

@app.get("/api/crawling/history")
async def get_crawling_history(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = None,
    status: Optional[str] = None,
    site_type: Optional[str] = None,
    tasktype: Optional[str] = None,
    scheduler_id: Optional[int] = None,
    sort_by: str = Query("CreatedAt", regex="^(Id|Tasktype|SiteType|JobType|Status|TotalItems|ProcessedItems|SuccessCount|FailCount|StartedAt|CompletedAt|CreatedAt)$"),
    sort_order: str = Query("desc", regex="^(asc|desc)$"),
    db: Session = Depends(get_db)
):
    """크롤링 로그 목록 조회"""
    try:
        # CrawlingJob과 Scheduler를 outer join하여 Category, JobContent 가져오기
        query = db.query(CrawlingJob, Scheduler).outerjoin(
            Scheduler, 
            CrawlingJob.Tasktype == Scheduler.Type
        )
        
        # 검색 필터
        if search:
            query = query.filter(
                or_(
                    CrawlingJob.SiteType.contains(search),
                    CrawlingJob.JobType.contains(search),
                    CrawlingJob.Tasktype.contains(search),
                    CrawlingJob.ErrorLog.contains(search),
                    Scheduler.Category.contains(search),
                    Scheduler.JobContent.contains(search)
                )
            )
        
        # 상태 필터
        if status:
            query = query.filter(CrawlingJob.Status == status)
        
        # 사이트 타입 필터
        if site_type:
            query = query.filter(CrawlingJob.SiteType == site_type)
        
        # 작업 타입 필터
        if tasktype:
            query = query.filter(CrawlingJob.Tasktype == tasktype)
        
        # 스케줄러 ID 필터
        if scheduler_id:
            query = query.filter(Scheduler.Id == scheduler_id)
        
        # 정렬
        if sort_by == "Id":
            order_by = CrawlingJob.Id
        elif sort_by == "Tasktype":
            order_by = CrawlingJob.Tasktype
        elif sort_by == "SiteType":
            order_by = CrawlingJob.SiteType
        elif sort_by == "JobType":
            order_by = CrawlingJob.JobType
        elif sort_by == "Status":
            order_by = CrawlingJob.Status
        elif sort_by == "TotalItems":
            order_by = CrawlingJob.TotalItems
        elif sort_by == "ProcessedItems":
            order_by = CrawlingJob.ProcessedItems
        elif sort_by == "SuccessCount":
            order_by = CrawlingJob.SuccessCount
        elif sort_by == "FailCount":
            order_by = CrawlingJob.FailCount
        elif sort_by == "StartedAt":
            order_by = CrawlingJob.StartedAt
        elif sort_by == "CompletedAt":
            order_by = CrawlingJob.CompletedAt
        else:  # CreatedAt
            order_by = CrawlingJob.CreatedAt
        
        if sort_order == "desc":
            query = query.order_by(order_by.desc())
        else:
            query = query.order_by(order_by.asc())
        
        # 전체 개수
        total_count = query.count()
        
        # 페이징
        results = query.offset((page - 1) * page_size).limit(page_size).all()
        
        return {
            "success": True,
            "data": {
                "items": [
                    {
                        "id": j.Id,
                        "tasktype": j.Tasktype,
                        "site_type": j.SiteType,
                        "job_type": j.JobType,
                        "status": j.Status,
                        "total_items": j.TotalItems,
                        "processed_items": j.ProcessedItems,
                        "success_count": j.SuccessCount,
                        "fail_count": j.FailCount,
                        "parameters": j.Parameters,
                        "error_log": j.ErrorLog,
                        "started_at": j.StartedAt.isoformat() if j.StartedAt else None,
                        "completed_at": j.CompletedAt.isoformat() if j.CompletedAt else None,
                        "created_at": j.CreatedAt.isoformat() if j.CreatedAt else None,
                        "category": s.Category if s else None,
                        "job_content": s.JobContent if s else None,
                    }
                    for j, s in results
                ],
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size
            }
        }
    except Exception as e:
        logger.error(f"Error getting crawling history: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/crawling/history/stats")
async def get_crawling_history_stats(
    scheduler_id: Optional[int] = Query(None, description="스케줄러 ID"),
    db: Session = Depends(get_db)
):
    """크롤링 히스토리 통계 조회 (스케줄러 ID별)"""
    try:
        # CrawlingJob과 Scheduler를 outer join
        query = db.query(CrawlingJob, Scheduler).outerjoin(
            Scheduler, 
            CrawlingJob.Tasktype == Scheduler.Type
        )
        
        # 스케줄러 ID 필터
        if scheduler_id:
            query = query.filter(Scheduler.Id == scheduler_id)
        
        # 전체 합계 (작업 개수)
        total_count = query.count()
        
        # 전체 상품 합계 (모든 작업의 TotalItems 합계)
        total_items_sum = query.with_entities(func.sum(CrawlingJob.TotalItems)).scalar() or 0
        
        # 전체 성공 작업 개수 (Status가 'Completed'이고 FailCount가 0인 경우)
        success_job_count = query.filter(
            CrawlingJob.Status == 'Completed',
            CrawlingJob.FailCount == 0
        ).count()
        
        # 전체 성공 상품 합계 (성공 작업의 SuccessCount 합계)
        success_items_sum = query.filter(
            CrawlingJob.Status == 'Completed',
            CrawlingJob.FailCount == 0
        ).with_entities(func.sum(CrawlingJob.SuccessCount)).scalar() or 0
        
        # 실패 작업 개수 (Status가 'Failed'이거나 FailCount > 0인 경우)
        fail_job_count = query.filter(
            or_(
                CrawlingJob.Status == 'Failed',
                CrawlingJob.FailCount > 0
            )
        ).count()
        
        # 실패 상품 합계 (실패 작업의 FailCount 합계)
        fail_items_sum = query.filter(
            or_(
                CrawlingJob.Status == 'Failed',
                CrawlingJob.FailCount > 0
            )
        ).with_entities(func.sum(CrawlingJob.FailCount)).scalar() or 0
        
        # 실패율 계산 (작업 기준)
        failure_rate = (fail_job_count / total_count * 100) if total_count > 0 else 0
        
        # 실패율 계산 (상품 기준)
        failure_rate_items = (fail_items_sum / total_items_sum * 100) if total_items_sum > 0 else 0
        
        # 평균 실행시간 계산 (StartedAt과 CompletedAt이 모두 있는 경우)
        # SQL Server에서는 DATEDIFF를 사용하여 초 단위 차이 계산
        from sqlalchemy import text
        
        avg_duration_seconds = None
        try:
            # SQL Server의 DATEDIFF 함수 사용 (초 단위)
            # SQLAlchemy의 text()를 사용하여 직접 SQL 작성
            avg_duration_sql = text("""
                SELECT AVG(DATEDIFF(SECOND, j.StartedAt, j.CompletedAt))
                FROM AS_CrawlingJobs j
                LEFT OUTER JOIN AS_Schedulers s ON j.Tasktype = s.Type
                WHERE j.StartedAt IS NOT NULL 
                  AND j.CompletedAt IS NOT NULL
            """)
            
            if scheduler_id:
                avg_duration_sql = text("""
                    SELECT AVG(DATEDIFF(SECOND, j.StartedAt, j.CompletedAt))
                    FROM AS_CrawlingJobs j
                    LEFT OUTER JOIN AS_Schedulers s ON j.Tasktype = s.Type
                    WHERE j.StartedAt IS NOT NULL 
                      AND j.CompletedAt IS NOT NULL
                      AND s.Id = :scheduler_id
                """)
                result = db.execute(avg_duration_sql, {"scheduler_id": scheduler_id}).scalar()
            else:
                result = db.execute(avg_duration_sql).scalar()
            
            if result:
                avg_duration_seconds = float(result)
        except Exception as e:
            logger.warning(f"평균 실행시간 계산 실패: {str(e)}")
            avg_duration_seconds = None
        
        # 마지막 실행시간 (가장 최근 CompletedAt 또는 StartedAt)
        last_execution = query.filter(
            or_(
                CrawlingJob.CompletedAt.isnot(None),
                CrawlingJob.StartedAt.isnot(None)
            )
        ).order_by(
            func.coalesce(CrawlingJob.CompletedAt, CrawlingJob.StartedAt).desc()
        ).first()
        
        last_execution_time = None
        if last_execution:
            job, scheduler = last_execution
            last_execution_time = job.CompletedAt if job.CompletedAt else job.StartedAt
            if last_execution_time:
                last_execution_time = last_execution_time.isoformat()
        
        return {
            "success": True,
            "data": {
                "total_count": total_count,
                "total_items_sum": int(total_items_sum),
                "success_count": success_job_count,
                "success_items_sum": int(success_items_sum),
                "fail_count": fail_job_count,
                "fail_items_sum": int(fail_items_sum),
                "failure_rate": round(failure_rate, 2),
                "failure_rate_items": round(failure_rate_items, 2),
                "avg_duration_seconds": avg_duration_seconds,
                "last_execution_time": last_execution_time
            }
        }
    except Exception as e:
        logger.error(f"Error getting crawling history stats: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/crawling/history/sse")
async def get_crawling_history_sse(
    request: Request,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = None,
    status: Optional[str] = None,
    site_type: Optional[str] = None,
    tasktype: Optional[str] = None,
    scheduler_id: Optional[int] = None,
    sort_by: str = Query("CreatedAt", regex="^(Id|Tasktype|SiteType|JobType|Status|TotalItems|ProcessedItems|SuccessCount|FailCount|StartedAt|CompletedAt|CreatedAt)$"),
    sort_order: str = Query("desc", regex="^(asc|desc)$"),
):
    """크롤링 로그 목록 SSE 스트리밍 (실시간 업데이트)"""
    async def event_generator():
        last_update_time = datetime.now()
        last_job_ids = set()
        
        try:
            while True:
                # 클라이언트 연결 확인
                try:
                    if await request.is_disconnected():
                        logger.info("SSE 클라이언트 연결 끊김 (크롤링 히스토리)")
                        break
                except (asyncio.CancelledError, RuntimeError):
                    # 연결 확인 중 취소되면 종료
                    logger.info("SSE 연결 확인 중 취소됨 (크롤링 히스토리)")
                    break
                
                # 데이터베이스 세션 생성
                db: Session = next(get_db())
                try:
                    # CrawlingJob과 Scheduler를 outer join하여 Category, JobContent 가져오기
                    query = db.query(CrawlingJob, Scheduler).outerjoin(
                        Scheduler, 
                        CrawlingJob.Tasktype == Scheduler.Type
                    )
                    
                    # 검색 필터
                    if search:
                        query = query.filter(
                            or_(
                                CrawlingJob.SiteType.contains(search),
                                CrawlingJob.JobType.contains(search),
                                CrawlingJob.Tasktype.contains(search),
                                CrawlingJob.ErrorLog.contains(search),
                                Scheduler.Category.contains(search),
                                Scheduler.JobContent.contains(search)
                            )
                        )
                    
                    # 상태 필터
                    if status:
                        query = query.filter(CrawlingJob.Status == status)
                    
                    # 사이트 타입 필터
                    if site_type:
                        query = query.filter(CrawlingJob.SiteType == site_type)
                    
                    # 작업 타입 필터
                    if tasktype:
                        query = query.filter(CrawlingJob.Tasktype == tasktype)
                    
                    # 스케줄러 ID 필터
                    if scheduler_id:
                        query = query.filter(Scheduler.Id == scheduler_id)
                    
                    # 정렬
                    if sort_by == "Id":
                        order_by = CrawlingJob.Id
                    elif sort_by == "Tasktype":
                        order_by = CrawlingJob.Tasktype
                    elif sort_by == "SiteType":
                        order_by = CrawlingJob.SiteType
                    elif sort_by == "JobType":
                        order_by = CrawlingJob.JobType
                    elif sort_by == "Status":
                        order_by = CrawlingJob.Status
                    elif sort_by == "TotalItems":
                        order_by = CrawlingJob.TotalItems
                    elif sort_by == "ProcessedItems":
                        order_by = CrawlingJob.ProcessedItems
                    elif sort_by == "SuccessCount":
                        order_by = CrawlingJob.SuccessCount
                    elif sort_by == "FailCount":
                        order_by = CrawlingJob.FailCount
                    elif sort_by == "StartedAt":
                        order_by = CrawlingJob.StartedAt
                    elif sort_by == "CompletedAt":
                        order_by = CrawlingJob.CompletedAt
                    else:  # CreatedAt
                        order_by = CrawlingJob.CreatedAt
                    
                    if sort_order == "desc":
                        query = query.order_by(order_by.desc())
                    else:
                        query = query.order_by(order_by.asc())
                    
                    # 전체 개수
                    total_count = query.count()
                    
                    # 페이징
                    results = query.offset((page - 1) * page_size).limit(page_size).all()
                    
                    # 현재 작업 ID 집합
                    current_job_ids = {j.Id for j, _ in results}
                    
                    # 변경사항 확인 (새로운 작업 추가 또는 기존 작업 업데이트)
                    has_changes = (
                        current_job_ids != last_job_ids or
                        any(
                            (j.CreatedAt and j.CreatedAt > last_update_time) or
                            (j.CompletedAt and j.CompletedAt and j.CompletedAt > last_update_time) or
                            (j.Status == "Running")  # 실행 중인 작업은 항상 업데이트
                            for j, _ in results
                        )
                    )
                    
                    if has_changes:
                        # 데이터 전송
                        items = [
                            {
                                "id": j.Id,
                                "tasktype": j.Tasktype,
                                "site_type": j.SiteType,
                                "job_type": j.JobType,
                                "status": j.Status,
                                "total_items": j.TotalItems,
                                "processed_items": j.ProcessedItems,
                                "success_count": j.SuccessCount,
                                "fail_count": j.FailCount,
                                "parameters": j.Parameters,
                                "error_log": j.ErrorLog,
                                "started_at": j.StartedAt.isoformat() if j.StartedAt else None,
                                "completed_at": j.CompletedAt.isoformat() if j.CompletedAt else None,
                                "created_at": j.CreatedAt.isoformat() if j.CreatedAt else None,
                                "category": s.Category if s else None,
                                "job_content": s.JobContent if s else None,
                            }
                            for j, s in results
                        ]
                        
                        data = {
                            "success": True,
                            "data": {
                                "items": items,
                                "total_count": total_count,
                                "page": page,
                                "page_size": page_size,
                                "total_pages": (total_count + page_size - 1) // page_size
                            }
                        }
                        
                        yield f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
                        
                        last_update_time = datetime.now()
                        last_job_ids = current_job_ids
                    else:
                        # 하트비트 전송 (연결 유지)
                        yield f"data: {json.dumps({'type': 'heartbeat', 'timestamp': datetime.now().isoformat()}, ensure_ascii=False)}\n\n"
                    
                except Exception as e:
                    logger.error(f"SSE 데이터 조회 오류: {str(e)}")
                    error_data = {
                        "success": False,
                        "error": str(e)
                    }
                    yield f"data: {json.dumps(error_data, ensure_ascii=False)}\n\n"
                finally:
                    db.close()
                
                # 2초마다 체크 (CancelledError 발생 시 즉시 종료)
                try:
                    await asyncio.sleep(2)
                except asyncio.CancelledError:
                    logger.info("SSE 연결 취소됨 (크롤링 히스토리)")
                    break
                
        except asyncio.CancelledError:
            # CancelledError는 정상적인 종료이므로 raise하지 않고 종료
            logger.info("SSE 연결 종료 (크롤링 히스토리)")
            # raise하지 않음 - 정상 종료로 처리
        except Exception as e:
            logger.error(f"SSE 스트림 오류 (크롤링 히스토리): {str(e)}")
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )

# ========== 시스템 로그 조회 ==========

@app.get("/api/system/logs")
async def get_system_logs(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = None,
    log_level: Optional[str] = None,
    log_levels: Optional[str] = None,  # 쉼표로 구분된 여러 레벨 (예: "Info,Error")
    source: Optional[str] = None,
    sort_by: str = Query("CreatedAt", regex="^(Id|LogLevel|Source|Message|CreatedAt)$"),
    sort_order: str = Query("desc", regex="^(asc|desc)$"),
    db: Session = Depends(get_db)
):
    """시스템 로그 목록 조회"""
    try:
        query = db.query(SystemLog)
        
        # 검색 필터
        if search:
            from sqlalchemy import or_
            query = query.filter(
                or_(
                    SystemLog.Message.contains(search),
                    SystemLog.Source.contains(search),
                    SystemLog.Exception.contains(search),
                    SystemLog.StackTrace.contains(search)
                )
            )
        
        # 로그 레벨 필터 (여러 레벨 지원)
        # log_levels가 있으면 우선 적용 (여러 레벨 필터링)
        if log_levels:
            # 쉼표로 구분된 여러 레벨 처리
            level_list = [level.strip() for level in log_levels.split(',') if level.strip()]
            if level_list:
                from sqlalchemy import or_
                query = query.filter(or_(*[SystemLog.LogLevel == level for level in level_list]))
                logger.info(f"Filtering by log_levels: {level_list}")
        # log_levels가 없고 log_level이 있으면 단일 레벨 필터링
        elif log_level:
            query = query.filter(SystemLog.LogLevel == log_level)
            logger.info(f"Filtering by log_level: {log_level}")
        
        # 소스 필터
        if source:
            query = query.filter(SystemLog.Source == source)
        
        # 정렬
        if sort_by == "Id":
            order_by = SystemLog.Id
        elif sort_by == "LogLevel":
            order_by = SystemLog.LogLevel
        elif sort_by == "Source":
            order_by = SystemLog.Source
        elif sort_by == "Message":
            order_by = SystemLog.Message
        else:  # CreatedAt
            order_by = SystemLog.CreatedAt
        
        if sort_order == "desc":
            query = query.order_by(order_by.desc())
        else:
            query = query.order_by(order_by.asc())
        
        # 전체 개수
        total_count = query.count()
        
        # 페이징
        logs = query.offset((page - 1) * page_size).limit(page_size).all()
        
        # 디버깅: 첫 번째 로그의 레벨 확인
        if logs:
            logger.info(f"First log level: {logs[0].LogLevel}")
        
        # 레벨별 카운트 계산 (필터 적용 전 전체 데이터 기준)
        level_counts = {}
        for level in ['Info', 'Warning', 'Error', 'Debug']:
            count = db.query(SystemLog).filter(SystemLog.LogLevel == level).count()
            level_counts[level] = count
        
        return {
            "success": True,
            "data": {
                "items": [
                    {
                        "id": log.Id,
                        "log_level": log.LogLevel,
                        "source": log.Source,
                        "message": log.Message,
                        "exception": log.Exception,
                        "stack_trace": log.StackTrace,
                        "additional_data": log.AdditionalData,
                        "created_at": log.CreatedAt.isoformat() if log.CreatedAt else None,
                    }
                    for log in logs
                ],
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size,
                "level_counts": level_counts
            }
        }
    except Exception as e:
        logger.error(f"Error getting system logs: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/system/logs/sse")
async def get_system_logs_sse(
    request: Request,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = None,
    log_level: Optional[str] = None,
    log_levels: Optional[str] = None,  # 쉼표로 구분된 여러 레벨 (예: "Info,Error")
    source: Optional[str] = None,
    sort_by: str = Query("CreatedAt", regex="^(Id|LogLevel|Source|Message|CreatedAt)$"),
    sort_order: str = Query("desc", regex="^(asc|desc)$"),
):
    """시스템 로그 목록 SSE 스트리밍 (실시간 업데이트)"""
    async def event_generator():
        last_update_time = datetime.now()
        last_log_ids = set()
        
        try:
            while True:
                # 클라이언트 연결 확인
                try:
                    if await request.is_disconnected():
                        logger.info("SSE 클라이언트 연결 끊김 (시스템 로그)")
                        break
                except (asyncio.CancelledError, RuntimeError):
                    # 연결 확인 중 취소되면 종료
                    logger.info("SSE 연결 확인 중 취소됨 (시스템 로그)")
                    break
                
                # 데이터베이스 세션 생성
                db: Session = next(get_db())
                try:
                    query = db.query(SystemLog)
                    
                    # 검색 필터
                    if search:
                        from sqlalchemy import or_
                        query = query.filter(
                            or_(
                                SystemLog.Message.contains(search),
                                SystemLog.Source.contains(search),
                                SystemLog.Exception.contains(search),
                                SystemLog.StackTrace.contains(search)
                            )
                        )
                    
                    # 로그 레벨 필터 (여러 레벨 지원)
                    if log_levels:
                        level_list = [level.strip() for level in log_levels.split(',') if level.strip()]
                        if level_list:
                            from sqlalchemy import or_
                            query = query.filter(or_(*[SystemLog.LogLevel == level for level in level_list]))
                    elif log_level:
                        query = query.filter(SystemLog.LogLevel == log_level)
                    
                    # 소스 필터
                    if source:
                        query = query.filter(SystemLog.Source == source)
                    
                    # 정렬
                    if sort_by == "Id":
                        order_by = SystemLog.Id
                    elif sort_by == "LogLevel":
                        order_by = SystemLog.LogLevel
                    elif sort_by == "Source":
                        order_by = SystemLog.Source
                    elif sort_by == "Message":
                        order_by = SystemLog.Message
                    else:  # CreatedAt
                        order_by = SystemLog.CreatedAt
                    
                    if sort_order == "desc":
                        query = query.order_by(order_by.desc())
                    else:
                        query = query.order_by(order_by.asc())
                    
                    # 전체 개수
                    total_count = query.count()
                    
                    # 페이징
                    logs = query.offset((page - 1) * page_size).limit(page_size).all()
                    
                    # 현재 로그 ID 집합
                    current_log_ids = {log.Id for log in logs}
                    
                    # 변경사항 확인 (새로운 로그 추가)
                    has_changes = (
                        current_log_ids != last_log_ids or
                        any(
                            log.CreatedAt and log.CreatedAt > last_update_time
                            for log in logs
                        )
                    )
                    
                    if has_changes:
                        # 레벨별 카운트 계산 (필터 적용 전 전체 데이터 기준)
                        level_counts = {}
                        for level in ['Info', 'Warning', 'Error', 'Debug']:
                            count = db.query(SystemLog).filter(SystemLog.LogLevel == level).count()
                            level_counts[level] = count
                        
                        # 데이터 전송
                        items = [
                            {
                                "id": log.Id,
                                "log_level": log.LogLevel,
                                "source": log.Source,
                                "message": log.Message,
                                "exception": log.Exception,
                                "stack_trace": log.StackTrace,
                                "additional_data": log.AdditionalData,
                                "created_at": log.CreatedAt.isoformat() if log.CreatedAt else None,
                            }
                            for log in logs
                        ]
                        
                        data = {
                            "items": items,
                            "total_count": total_count,
                            "level_counts": level_counts
                        }
                        
                        yield f"event: system_log_update\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
                        
                        last_update_time = datetime.now()
                        last_log_ids = current_log_ids
                    else:
                        # 하트비트 전송 (연결 유지)
                        yield f"data: {json.dumps({'type': 'heartbeat', 'timestamp': datetime.now().isoformat()}, ensure_ascii=False)}\n\n"
                    
                except Exception as e:
                    logger.error(f"SSE 데이터 조회 오류: {str(e)}")
                    error_data = {
                        "success": False,
                        "error": str(e)
                    }
                    yield f"data: {json.dumps(error_data, ensure_ascii=False)}\n\n"
                finally:
                    db.close()
                
                # 2초마다 체크 (CancelledError 발생 시 즉시 종료)
                try:
                    await asyncio.sleep(2)
                except asyncio.CancelledError:
                    logger.info("SSE 연결 취소됨 (시스템 로그)")
                    break
                
        except asyncio.CancelledError:
            # CancelledError는 정상적인 종료이므로 raise하지 않고 종료
            logger.info("SSE 연결 종료 (시스템 로그)")
            # raise하지 않음 - 정상 종료로 처리
        except Exception as e:
            logger.error(f"SSE 스트림 오류: {str(e)}")
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )

# ========== 스케줄러 관리 ==========

class SchedulerCreateRequest(BaseModel):
    type: str
    site: Optional[str] = None
    category: Optional[str] = None
    job_content: Optional[str] = None
    job_quantity: Optional[int] = None
    job_cycle: Optional[str] = None
    status: str = "Active"
    parameters: Optional[dict] = None

class SchedulerUpdateRequest(BaseModel):
    type: Optional[str] = None
    site: Optional[str] = None
    category: Optional[str] = None
    job_content: Optional[str] = None
    job_quantity: Optional[int] = None
    job_cycle: Optional[str] = None
    status: Optional[str] = None
    parameters: Optional[dict] = None

@app.get("/api/schedulers")
async def get_schedulers(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: Optional[str] = None,
    type: Optional[str] = None,
    category: Optional[str] = None,
    sort_by: str = Query("Id", regex="^(Id|Type|Site|Category|JobContent|JobQuantity|JobCycle|Status|LastExecutedAt)$"),
    sort_order: str = Query("desc", regex="^(asc|desc)$"),
    db: Session = Depends(get_db)
):
    """스케줄러 목록 조회"""
    try:
        # 테이블이 없을 경우를 대비해 빈 결과 반환
        try:
            query = db.query(Scheduler)
        except Exception as table_error:
            logger.warning(f"Table may not exist: {str(table_error)}")
            # 테이블 생성 시도
            try:
                Base.metadata.create_all(bind=engine, tables=[Scheduler.__table__])
                logger.info("Scheduler table created")
                query = db.query(Scheduler)
            except Exception as create_error:
                logger.error(f"Failed to create table: {str(create_error)}")
                return {
                    "success": True,
                    "data": {
                        "items": [],
                        "total_count": 0,
                        "page": page,
                        "page_size": page_size,
                        "total_pages": 0
                    }
                }
        
        # 검색 필터
        if search:
            from sqlalchemy import or_
            query = query.filter(
                or_(
                    Scheduler.JobContent.contains(search),
                    Scheduler.Category.contains(search),
                    Scheduler.Type.contains(search),
                    Scheduler.Site.contains(search)
                )
            )
        
        # 타입 필터
        if type:
            query = query.filter(Scheduler.Type == type)
        
        # 카테고리 필터
        if category:
            query = query.filter(Scheduler.Category == category)
        
        # 정렬
        if sort_by == "Id":
            order_by = Scheduler.Id
        elif sort_by == "Type":
            order_by = Scheduler.Type
        elif sort_by == "Site":
            order_by = Scheduler.Site
        elif sort_by == "Category":
            order_by = Scheduler.Category
        elif sort_by == "JobContent":
            order_by = Scheduler.JobContent
        elif sort_by == "JobQuantity":
            order_by = Scheduler.JobQuantity
        elif sort_by == "JobCycle":
            order_by = Scheduler.JobCycle
        elif sort_by == "Status":
            order_by = Scheduler.Status
        else:  # LastExecutedAt
            order_by = Scheduler.LastExecutedAt
        
        if sort_order == "desc":
            query = query.order_by(order_by.desc())
        else:
            query = query.order_by(order_by.asc())
        
        # 전체 개수
        total_count = query.count()
        
        # 페이징
        schedulers = query.offset((page - 1) * page_size).limit(page_size).all()
        
        return {
            "success": True,
            "data": {
                "items": [
                    {
                        "id": s.Id,
                        "type": s.Type,
                        "site": s.Site,
                        "category": s.Category or "-",
                        "job_content": s.JobContent,
                        "job_quantity": s.JobQuantity,
                        "job_cycle": s.JobCycle or "-",
                        "last_executed_at": s.LastExecutedAt.isoformat() if s.LastExecutedAt else None,
                        "status": s.Status,
                    }
                    for s in schedulers
                ],
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size
            }
        }
    except Exception as e:
        logger.error(f"Error getting schedulers: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/schedulers/{scheduler_id}")
async def get_scheduler(scheduler_id: int, db: Session = Depends(get_db)):
    """스케줄러 상세 조회"""
    try:
        scheduler = db.query(Scheduler).filter(Scheduler.Id == scheduler_id).first()
        if not scheduler:
            raise HTTPException(status_code=404, detail="스케줄러를 찾을 수 없습니다.")
        
        return {
            "success": True,
            "data": {
                "id": scheduler.Id,
                "type": scheduler.Type,
                "site": scheduler.Site,
                "category": scheduler.Category,
                "job_content": scheduler.JobContent,
                "job_quantity": scheduler.JobQuantity,
                "job_cycle": scheduler.JobCycle,
                "last_executed_at": scheduler.LastExecutedAt.isoformat() if scheduler.LastExecutedAt else None,
                "status": scheduler.Status,
                "parameters": scheduler.Parameters,
                "created_at": scheduler.CreatedAt.isoformat() if scheduler.CreatedAt else None,
                "updated_at": scheduler.UpdatedAt.isoformat() if scheduler.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting scheduler: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/schedulers")
async def create_scheduler(request: SchedulerCreateRequest, db: Session = Depends(get_db)):
    """스케줄러 생성"""
    try:
        import json
        # 동기화 타입일 때 JobContent 기본값 설정
        job_content = request.job_content
        if request.type.lower() in ["sync", "동기화", "synchronization"]:
            if not job_content:
                job_content = "동기화"
        
        scheduler = Scheduler(
            Type=request.type,
            Site=request.site,
            Category=request.category,
            JobContent=job_content,
            JobQuantity=request.job_quantity,
            JobCycle=request.job_cycle,
            Status=request.status,
            Parameters=json.dumps(request.parameters) if request.parameters else None
        )
        db.add(scheduler)
        db.commit()
        db.refresh(scheduler)
        
        # 백그라운드 스케줄러에 추가
        if scheduler.Status == "Active":
            scheduler_service.add_scheduler_job(scheduler)
        
        # 시스템 로그 추가
        try:
            log_message = f"스케줄러 추가: ID={scheduler.Id}, Type={scheduler.Type}, Site={scheduler.Site}, JobContent={scheduler.JobContent}, Status={scheduler.Status}"
            system_log = SystemLog(
                LogLevel="Info",
                Source="SchedulerManagement",
                Message=log_message,
                AdditionalData=json.dumps({
                    "scheduler_id": scheduler.Id,
                    "type": scheduler.Type,
                    "site": scheduler.Site,
                    "category": scheduler.Category,
                    "job_content": scheduler.JobContent,
                    "job_quantity": scheduler.JobQuantity,
                    "job_cycle": scheduler.JobCycle,
                    "status": scheduler.Status,
                    "action": "create"
                }, ensure_ascii=False)
            )
            db.add(system_log)
            db.commit()
        except Exception as log_error:
            logger.error(f"시스템 로그 저장 실패: {str(log_error)}")
            # 로그 저장 실패해도 메인 작업은 계속 진행
        
        return {
            "success": True,
            "data": {
                "id": scheduler.Id,
                "type": scheduler.Type,
                "site": scheduler.Site,
                "category": scheduler.Category,
                "job_content": scheduler.JobContent,
                "job_quantity": scheduler.JobQuantity,
                "job_cycle": scheduler.JobCycle,
                "status": scheduler.Status,
            }
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating scheduler: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/schedulers/{scheduler_id}")
async def update_scheduler(scheduler_id: int, request: SchedulerUpdateRequest, db: Session = Depends(get_db)):
    """스케줄러 수정"""
    try:
        import json
        scheduler = db.query(Scheduler).filter(Scheduler.Id == scheduler_id).first()
        if not scheduler:
            raise HTTPException(status_code=404, detail="스케줄러를 찾을 수 없습니다.")
        
        # 변경 전 값 저장 (로그용)
        old_status = scheduler.Status
        changed_fields = []
        
        if request.type is not None and scheduler.Type != request.type:
            changed_fields.append(f"Type: {scheduler.Type} -> {request.type}")
            scheduler.Type = request.type
        if request.site is not None and scheduler.Site != request.site:
            changed_fields.append(f"Site: {scheduler.Site} -> {request.site}")
            scheduler.Site = request.site
        if request.category is not None and scheduler.Category != request.category:
            changed_fields.append(f"Category: {scheduler.Category} -> {request.category}")
            scheduler.Category = request.category
        if request.job_content is not None and scheduler.JobContent != request.job_content:
            changed_fields.append(f"JobContent: {scheduler.JobContent} -> {request.job_content}")
            scheduler.JobContent = request.job_content
        if request.job_quantity is not None and scheduler.JobQuantity != request.job_quantity:
            changed_fields.append(f"JobQuantity: {scheduler.JobQuantity} -> {request.job_quantity}")
            scheduler.JobQuantity = request.job_quantity
        if request.job_cycle is not None and scheduler.JobCycle != request.job_cycle:
            changed_fields.append(f"JobCycle: {scheduler.JobCycle} -> {request.job_cycle}")
            scheduler.JobCycle = request.job_cycle
        if request.status is not None and scheduler.Status != request.status:
            changed_fields.append(f"Status: {scheduler.Status} -> {request.status}")
            scheduler.Status = request.status
        if request.parameters is not None:
            scheduler.Parameters = json.dumps(request.parameters)
            changed_fields.append("Parameters: updated")
        
        scheduler.UpdatedAt = datetime.now()
        db.commit()
        db.refresh(scheduler)
        
        # 백그라운드 스케줄러 업데이트
        if scheduler.Status == "Active":
            scheduler_service.add_scheduler_job(scheduler)
        else:
            scheduler_service.remove_scheduler_job(scheduler_id)
        
        # 시스템 로그 추가
        try:
            if changed_fields:
                # 상태 변경이 포함되어 있는지 확인
                is_status_change = old_status != scheduler.Status if request.status is not None else False
                
                if is_status_change:
                    log_message = f"스케줄러 상태 변경: ID={scheduler_id}, {old_status} -> {scheduler.Status}"
                else:
                    log_message = f"스케줄러 편집: ID={scheduler_id}, 변경사항: {', '.join(changed_fields)}"
                
                system_log = SystemLog(
                    LogLevel="Info",
                    Source="SchedulerManagement",
                    Message=log_message,
                    AdditionalData=json.dumps({
                        "scheduler_id": scheduler_id,
                        "changed_fields": changed_fields,
                        "old_status": old_status if is_status_change else None,
                        "new_status": scheduler.Status if is_status_change else None,
                        "action": "status_change" if is_status_change else "update"
                    }, ensure_ascii=False)
                )
                db.add(system_log)
                db.commit()
        except Exception as log_error:
            logger.error(f"시스템 로그 저장 실패: {str(log_error)}")
            # 로그 저장 실패해도 메인 작업은 계속 진행
        
        return {
            "success": True,
            "data": {
                "id": scheduler.Id,
                "type": scheduler.Type,
                "site": scheduler.Site,
                "category": scheduler.Category,
                "job_content": scheduler.JobContent,
                "job_quantity": scheduler.JobQuantity,
                "job_cycle": scheduler.JobCycle,
                "status": scheduler.Status,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating scheduler: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/schedulers/{scheduler_id}")
async def delete_scheduler(scheduler_id: int, db: Session = Depends(get_db)):
    """스케줄러 삭제"""
    try:
        import json
        scheduler = db.query(Scheduler).filter(Scheduler.Id == scheduler_id).first()
        if not scheduler:
            raise HTTPException(status_code=404, detail="스케줄러를 찾을 수 없습니다.")
        
        # 삭제 전 정보 저장 (로그용)
        scheduler_info = {
            "id": scheduler.Id,
            "type": scheduler.Type,
            "site": scheduler.Site,
            "category": scheduler.Category,
            "job_content": scheduler.JobContent,
            "status": scheduler.Status
        }
        
        scheduler_id_to_remove = scheduler.Id
        db.delete(scheduler)
        db.commit()
        
        # 백그라운드 스케줄러에서 제거
        scheduler_service.remove_scheduler_job(scheduler_id_to_remove)
        
        # 시스템 로그 추가
        try:
            log_message = f"스케줄러 삭제: ID={scheduler_id}, Type={scheduler_info['type']}, Site={scheduler_info['site']}, JobContent={scheduler_info['job_content']}"
            system_log = SystemLog(
                LogLevel="Info",
                Source="SchedulerManagement",
                Message=log_message,
                AdditionalData=json.dumps({
                    "scheduler_id": scheduler_id,
                    "deleted_scheduler": scheduler_info,
                    "action": "delete"
                }, ensure_ascii=False)
            )
            db.add(system_log)
            db.commit()
        except Exception as log_error:
            logger.error(f"시스템 로그 저장 실패: {str(log_error)}")
            # 로그 저장 실패해도 메인 작업은 계속 진행
        
        return {"success": True, "message": "스케줄러가 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting scheduler: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/schedulers/{scheduler_id}/execute")
async def execute_scheduler(scheduler_id: int, db: Session = Depends(get_db)):
    """스케줄러 실행 (비동기 작업으로 백그라운드 실행)"""
    try:
        import json
        scheduler = db.query(Scheduler).filter(Scheduler.Id == scheduler_id).first()
        if not scheduler:
            raise HTTPException(status_code=404, detail="스케줄러를 찾을 수 없습니다.")
        
        # 비동기 작업으로 백그라운드에서 실행 (즉시 응답 반환)
        import asyncio
        asyncio.create_task(scheduler_service.execute_scheduler_job(scheduler_id))
        
        logger.info(f"스케줄러 실행 요청: ID={scheduler_id} (백그라운드 작업으로 시작됨)")
        
        # 시스템 로그 추가
        try:
            log_message = f"스케줄러 수동 실행: ID={scheduler_id}, Type={scheduler.Type}, Site={scheduler.Site}, JobContent={scheduler.JobContent}"
            system_log = SystemLog(
                LogLevel="Info",
                Source="SchedulerManagement",
                Message=log_message,
                AdditionalData=json.dumps({
                    "scheduler_id": scheduler_id,
                    "type": scheduler.Type,
                    "site": scheduler.Site,
                    "job_content": scheduler.JobContent,
                    "action": "execute_manual"
                }, ensure_ascii=False)
            )
            db.add(system_log)
            db.commit()
        except Exception as log_error:
            logger.error(f"시스템 로그 저장 실패: {str(log_error)}")
            # 로그 저장 실패해도 메인 작업은 계속 진행
        
        return {
            "success": True,
            "message": "작업이 백그라운드에서 실행 중입니다.",
            "scheduler_id": scheduler_id
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error executing scheduler: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 스토어별 상품등록 관리 ==========

class RegisteredProductCreate(BaseModel):
    product_id: int
    marketplace_setting_id: int
    upload_options: Optional[dict] = None

class RegisteredProductUpdate(BaseModel):
    upload_options: Optional[dict] = None
    status: Optional[str] = None

@app.get("/api/sellers/registered-products")
async def get_registered_products(
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=100),
    search: Optional[str] = Query(None),
    marketplace_setting_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    sort_by: str = Query("CreatedAt"),
    sort_order: str = Query("desc"),
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """등록된 상품 목록 조회"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        # 기본 쿼리: 현재 사용자의 마켓플레이스 설정에 연결된 등록된 상품만 조회
        # CrawledProduct를 항상 조인 (정렬 및 검색을 위해)
        query = db.query(RegisteredProduct).join(
            UserMarketplaceSetting,
            RegisteredProduct.UserMarketplaceSettingId == UserMarketplaceSetting.Id
        ).join(
            CrawledProduct,
            RegisteredProduct.ProductId == CrawledProduct.Id
        ).filter(
            UserMarketplaceSetting.UserId == current_user.Id
        )
        
        # 마켓플레이스 설정 필터
        if marketplace_setting_id:
            query = query.filter(
                RegisteredProduct.UserMarketplaceSettingId == marketplace_setting_id
            )
        
        # 상태 필터
        if status:
            query = query.filter(RegisteredProduct.Status == status)
        
        # 검색 필터 (상품명)
        if search:
            query = query.filter(
                CrawledProduct.ProductName.contains(search)
            )
        
        # 정렬
        from sqlalchemy.orm import joinedload
        sort_field_map = {
            "Id": RegisteredProduct.Id,
            "ProductName": CrawledProduct.ProductName,
            "Status": RegisteredProduct.Status,
            "RegisteredAt": RegisteredProduct.RegisteredAt,
            "CreatedAt": RegisteredProduct.CreatedAt,
        }
        
        sort_field = sort_field_map.get(sort_by, RegisteredProduct.CreatedAt)
        if sort_order.lower() == "asc":
            query = query.order_by(sort_field.asc())
        else:
            query = query.order_by(sort_field.desc())
        
        # 전체 개수
        total_count = query.count()
        
        # 페이지네이션
        offset = (page - 1) * page_size
        registered_products = query.offset(offset).limit(page_size).all()
        
        # 결과 포맷팅
        items = []
        for rp in registered_products:
            # 관련 데이터 조회
            product = db.query(CrawledProduct).filter(CrawledProduct.Id == rp.ProductId).first()
            setting = db.query(UserMarketplaceSetting).options(
                joinedload(UserMarketplaceSetting.MarketplaceSite)
            ).filter(UserMarketplaceSetting.Id == rp.UserMarketplaceSettingId).first()
            
            items.append({
                "id": rp.Id,
                "product_id": rp.ProductId,
                "marketplace_setting_id": rp.UserMarketplaceSettingId,
                "marketplace_name": setting.MarketplaceSite.MarketplaceName if setting and setting.MarketplaceSite else None,
                "marketplace_type": setting.MarketplaceSite.MarketplaceType if setting and setting.MarketplaceSite else None,
                "product_name": product.ProductName if product else None,
                "product_url": product.ProductUrl if product else None,
                "price": float(product.Price) if product and product.Price else None,
                "status": rp.Status,
                "marketplace_product_id": rp.MarketplaceProductId,
                "registered_at": rp.RegisteredAt.isoformat() if rp.RegisteredAt else None,
                "updated_at": rp.UpdatedAt.isoformat() if rp.UpdatedAt else None,
                "created_at": rp.CreatedAt.isoformat() if rp.CreatedAt else None,
                "error_message": rp.ErrorMessage,
            })
        
        total_pages = (total_count + page_size - 1) // page_size
        
        return {
            "success": True,
            "data": {
                "items": items,
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting registered products: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/sellers/registered-products/{registered_product_id}")
async def get_registered_product(
    registered_product_id: int,
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """등록된 상품 상세 조회"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        rp = db.query(RegisteredProduct).join(
            UserMarketplaceSetting,
            RegisteredProduct.UserMarketplaceSettingId == UserMarketplaceSetting.Id
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not rp:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
        
        # 관련 데이터 조회
        product = db.query(CrawledProduct).filter(CrawledProduct.Id == rp.ProductId).first()
        setting = db.query(UserMarketplaceSetting).options(
            joinedload(UserMarketplaceSetting.MarketplaceSite)
        ).filter(UserMarketplaceSetting.Id == rp.UserMarketplaceSettingId).first()
        
        upload_options = None
        if rp.UploadOptions:
            try:
                upload_options = json.loads(rp.UploadOptions)
            except:
                pass
        
        return {
            "success": True,
            "data": {
                "id": rp.Id,
                "product_id": rp.ProductId,
                "marketplace_setting_id": rp.UserMarketplaceSettingId,
                "marketplace_name": setting.MarketplaceSite.MarketplaceName if setting and setting.MarketplaceSite else None,
                "marketplace_type": setting.MarketplaceSite.MarketplaceType if setting and setting.MarketplaceSite else None,
                "product_name": product.ProductName if product else None,
                "product_url": product.ProductUrl if product else None,
                "price": float(product.Price) if product and product.Price else None,
                "status": rp.Status,
                "marketplace_product_id": rp.MarketplaceProductId,
                "registered_at": rp.RegisteredAt.isoformat() if rp.RegisteredAt else None,
                "updated_at": rp.UpdatedAt.isoformat() if rp.UpdatedAt else None,
                "created_at": rp.CreatedAt.isoformat() if rp.CreatedAt else None,
                "error_message": rp.ErrorMessage,
                "upload_options": upload_options,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting registered product: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/sellers/registered-products")
async def create_registered_product(
    data: RegisteredProductCreate,
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """상품 등록"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        # 상품 존재 확인
        product = db.query(CrawledProduct).filter(CrawledProduct.Id == data.product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail="상품을 찾을 수 없습니다.")
        
        # 마켓플레이스 설정 확인 (현재 사용자 소유)
        setting = db.query(UserMarketplaceSetting).filter(
            UserMarketplaceSetting.Id == data.marketplace_setting_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        if not setting:
            raise HTTPException(status_code=404, detail="마켓플레이스 설정을 찾을 수 없습니다.")
        
        # 중복 등록 확인
        existing = db.query(RegisteredProduct).filter(
            RegisteredProduct.ProductId == data.product_id,
            RegisteredProduct.UserMarketplaceSettingId == data.marketplace_setting_id
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="이미 등록된 상품입니다.")
        
        # 등록된 상품 생성
        upload_options_str = None
        if data.upload_options:
            upload_options_str = json.dumps(data.upload_options, ensure_ascii=False)
        
        rp = RegisteredProduct(
            ProductId=data.product_id,
            UserMarketplaceSettingId=data.marketplace_setting_id,
            Status="pending",
            UploadOptions=upload_options_str
        )
        db.add(rp)
        db.commit()
        db.refresh(rp)
        
        # TODO: 실제 마켓플레이스 API 호출하여 상품 등록
        # 현재는 pending 상태로만 저장
        
        return {
            "success": True,
            "data": {
                "id": rp.Id,
                "product_id": rp.ProductId,
                "marketplace_setting_id": rp.UserMarketplaceSettingId,
                "status": rp.Status,
                "created_at": rp.CreatedAt.isoformat() if rp.CreatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating registered product: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/sellers/registered-products/{registered_product_id}")
async def update_registered_product(
    registered_product_id: int,
    data: RegisteredProductUpdate,
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """등록된 상품 수정"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        rp = db.query(RegisteredProduct).join(
            UserMarketplaceSetting,
            RegisteredProduct.UserMarketplaceSettingId == UserMarketplaceSetting.Id
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not rp:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
        
        # 업데이트
        if data.upload_options is not None:
            rp.UploadOptions = json.dumps(data.upload_options, ensure_ascii=False)
        
        if data.status:
            rp.Status = data.status
            if data.status == "registered":
                rp.RegisteredAt = datetime.now()
        
        rp.UpdatedAt = datetime.now()
        db.commit()
        db.refresh(rp)
        
        return {
            "success": True,
            "data": {
                "id": rp.Id,
                "status": rp.Status,
                "updated_at": rp.UpdatedAt.isoformat() if rp.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating registered product: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/sellers/registered-products/{registered_product_id}")
async def delete_registered_product(
    registered_product_id: int,
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """등록된 상품 삭제"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        rp = db.query(RegisteredProduct).join(
            UserMarketplaceSetting,
            RegisteredProduct.UserMarketplaceSettingId == UserMarketplaceSetting.Id
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not rp:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
        
        db.delete(rp)
        db.commit()
        
        return {"success": True, "message": "등록된 상품이 삭제되었습니다."}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting registered product: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/sellers/registered-products/{registered_product_id}/reregister")
async def reregister_product(
    registered_product_id: int,
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """상품 재등록"""
    try:
        if not current_user:
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        rp = db.query(RegisteredProduct).join(
            UserMarketplaceSetting,
            RegisteredProduct.UserMarketplaceSettingId == UserMarketplaceSetting.Id
        ).filter(
            RegisteredProduct.Id == registered_product_id,
            UserMarketplaceSetting.UserId == current_user.Id
        ).first()
        
        if not rp:
            raise HTTPException(status_code=404, detail="등록된 상품을 찾을 수 없습니다.")
        
        # 상태를 pending으로 변경하고 에러 메시지 초기화
        rp.Status = "pending"
        rp.ErrorMessage = None
        rp.UpdatedAt = datetime.now()
        db.commit()
        db.refresh(rp)
        
        # TODO: 실제 마켓플레이스 API 호출하여 상품 재등록
        
        return {
            "success": True,
            "data": {
                "id": rp.Id,
                "status": rp.Status,
                "updated_at": rp.UpdatedAt.isoformat() if rp.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error reregistering product: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 요금제 관리 API ==========

class SubscriptionPlanCreate(BaseModel):
    """요금제 생성 DTO"""
    plan_name: str
    plan_code: str
    description: Optional[str] = None
    price: float
    billing_cycle: str = "monthly"
    max_users: Optional[int] = None
    max_products: Optional[int] = None
    max_crawling_jobs: Optional[int] = None
    max_marketplaces: Optional[int] = None
    features: Optional[str] = None
    is_active: bool = True
    is_featured: bool = False
    sort_order: int = 0

class SubscriptionPlanUpdate(BaseModel):
    """요금제 수정 DTO"""
    plan_name: Optional[str] = None
    plan_code: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    billing_cycle: Optional[str] = None
    max_users: Optional[int] = None
    max_products: Optional[int] = None
    max_crawling_jobs: Optional[int] = None
    max_marketplaces: Optional[int] = None
    features: Optional[str] = None
    is_active: Optional[bool] = None
    is_featured: Optional[bool] = None
    sort_order: Optional[int] = None

@app.get("/api/subscription-plans")
async def get_subscription_plans(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: Optional[str] = None,
    is_active: Optional[bool] = None,
    sort_by: str = "SortOrder",
    sort_order: str = "asc",
    db: Session = Depends(get_db)
):
    """요금제 목록 조회"""
    try:
        query = db.query(SubscriptionPlan)
        
        # 검색 조건
        if search:
            query = query.filter(
                or_(
                    SubscriptionPlan.PlanName.like(f"%{search}%"),
                    SubscriptionPlan.PlanCode.like(f"%{search}%"),
                    SubscriptionPlan.Description.like(f"%{search}%")
                )
            )
        
        # 활성화 필터
        if is_active is not None:
            query = query.filter(SubscriptionPlan.IsActive == is_active)
        
        # 정렬
        sort_column = getattr(SubscriptionPlan, sort_by, SubscriptionPlan.SortOrder)
        if sort_order.lower() == "desc":
            query = query.order_by(sort_column.desc())
        else:
            query = query.order_by(sort_column.asc())
        
        # 총 개수
        total_count = query.count()
        
        # 페이징
        offset = (page - 1) * page_size
        items = query.offset(offset).limit(page_size).all()
        
        # 응답 데이터 변환
        data = []
        for plan in items:
            data.append({
                "id": plan.Id,
                "plan_name": plan.PlanName,
                "plan_code": plan.PlanCode,
                "description": plan.Description,
                "price": float(plan.Price) if plan.Price else 0,
                "billing_cycle": plan.BillingCycle,
                "max_users": plan.MaxUsers,
                "max_products": plan.MaxProducts,
                "max_crawling_jobs": plan.MaxCrawlingJobs,
                "max_marketplaces": plan.MaxMarketplaces,
                "features": plan.Features,
                "is_active": plan.IsActive,
                "is_featured": plan.IsFeatured,
                "sort_order": plan.SortOrder,
                "created_at": plan.CreatedAt.isoformat() if plan.CreatedAt else None,
                "updated_at": plan.UpdatedAt.isoformat() if plan.UpdatedAt else None,
            })
        
        return {
            "success": True,
            "data": {
                "items": data,
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size,
            }
        }
    except Exception as e:
        logger.error(f"Error fetching subscription plans: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/subscription-plans/{plan_id}")
async def get_subscription_plan(
    plan_id: int,
    db: Session = Depends(get_db)
):
    """요금제 상세 조회"""
    try:
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.Id == plan_id).first()
        if not plan:
            raise HTTPException(status_code=404, detail="요금제를 찾을 수 없습니다.")
        
        return {
            "success": True,
            "data": {
                "id": plan.Id,
                "plan_name": plan.PlanName,
                "plan_code": plan.PlanCode,
                "description": plan.Description,
                "price": float(plan.Price) if plan.Price else 0,
                "billing_cycle": plan.BillingCycle,
                "max_users": plan.MaxUsers,
                "max_products": plan.MaxProducts,
                "max_crawling_jobs": plan.MaxCrawlingJobs,
                "max_marketplaces": plan.MaxMarketplaces,
                "features": plan.Features,
                "is_active": plan.IsActive,
                "is_featured": plan.IsFeatured,
                "sort_order": plan.SortOrder,
                "created_at": plan.CreatedAt.isoformat() if plan.CreatedAt else None,
                "updated_at": plan.UpdatedAt.isoformat() if plan.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching subscription plan: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/subscription-plans")
async def create_subscription_plan(
    plan_data: SubscriptionPlanCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """요금제 생성 (관리자만)"""
    try:
        # 관리자 권한 확인
        if not current_user or not auth_service.is_admin(db, current_user):
            raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")
        
        # 중복 확인
        existing_plan = db.query(SubscriptionPlan).filter(
            SubscriptionPlan.PlanCode == plan_data.plan_code
        ).first()
        if existing_plan:
            raise HTTPException(status_code=400, detail="이미 존재하는 요금제 코드입니다.")
        
        # 요금제 생성
        new_plan = SubscriptionPlan(
            PlanName=plan_data.plan_name,
            PlanCode=plan_data.plan_code,
            Description=plan_data.description,
            Price=plan_data.price,
            BillingCycle=plan_data.billing_cycle,
            MaxUsers=plan_data.max_users,
            MaxProducts=plan_data.max_products,
            MaxCrawlingJobs=plan_data.max_crawling_jobs,
            MaxMarketplaces=plan_data.max_marketplaces,
            Features=plan_data.features,
            IsActive=plan_data.is_active,
            IsFeatured=plan_data.is_featured,
            SortOrder=plan_data.sort_order,
        )
        db.add(new_plan)
        db.commit()
        db.refresh(new_plan)
        
        return {
            "success": True,
            "data": {
                "id": new_plan.Id,
                "plan_name": new_plan.PlanName,
                "plan_code": new_plan.PlanCode,
                "created_at": new_plan.CreatedAt.isoformat() if new_plan.CreatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating subscription plan: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/subscription-plans/{plan_id}")
async def update_subscription_plan(
    plan_id: int,
    plan_data: SubscriptionPlanUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """요금제 수정 (관리자만)"""
    try:
        # 관리자 권한 확인
        if not current_user or not auth_service.is_admin(db, current_user):
            raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")
        
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.Id == plan_id).first()
        if not plan:
            raise HTTPException(status_code=404, detail="요금제를 찾을 수 없습니다.")
        
        # 요금제 코드 중복 확인
        if plan_data.plan_code and plan_data.plan_code != plan.PlanCode:
            existing_plan = db.query(SubscriptionPlan).filter(
                SubscriptionPlan.PlanCode == plan_data.plan_code,
                SubscriptionPlan.Id != plan_id
            ).first()
            if existing_plan:
                raise HTTPException(status_code=400, detail="이미 존재하는 요금제 코드입니다.")
        
        # 업데이트
        if plan_data.plan_name is not None:
            plan.PlanName = plan_data.plan_name
        if plan_data.plan_code is not None:
            plan.PlanCode = plan_data.plan_code
        if plan_data.description is not None:
            plan.Description = plan_data.description
        if plan_data.price is not None:
            plan.Price = plan_data.price
        if plan_data.billing_cycle is not None:
            plan.BillingCycle = plan_data.billing_cycle
        if plan_data.max_users is not None:
            plan.MaxUsers = plan_data.max_users
        if plan_data.max_products is not None:
            plan.MaxProducts = plan_data.max_products
        if plan_data.max_crawling_jobs is not None:
            plan.MaxCrawlingJobs = plan_data.max_crawling_jobs
        if plan_data.max_marketplaces is not None:
            plan.MaxMarketplaces = plan_data.max_marketplaces
        if plan_data.features is not None:
            plan.Features = plan_data.features
        if plan_data.is_active is not None:
            plan.IsActive = plan_data.is_active
        if plan_data.is_featured is not None:
            plan.IsFeatured = plan_data.is_featured
        if plan_data.sort_order is not None:
            plan.SortOrder = plan_data.sort_order
        
        plan.UpdatedAt = datetime.now()
        db.commit()
        db.refresh(plan)
        
        return {
            "success": True,
            "data": {
                "id": plan.Id,
                "plan_name": plan.PlanName,
                "updated_at": plan.UpdatedAt.isoformat() if plan.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating subscription plan: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/subscription-plans/{plan_id}")
async def delete_subscription_plan(
    plan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """요금제 삭제 (관리자만)"""
    try:
        # 관리자 권한 확인
        if not current_user or not auth_service.is_admin(db, current_user):
            raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")
        
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.Id == plan_id).first()
        if not plan:
            raise HTTPException(status_code=404, detail="요금제를 찾을 수 없습니다.")
        
        # 사용 중인 구독이 있는지 확인
        active_subscriptions = db.query(UserSubscription).filter(
            UserSubscription.PlanId == plan_id,
            UserSubscription.Status == "active"
        ).count()
        
        if active_subscriptions > 0:
            raise HTTPException(
                status_code=400, 
                detail=f"활성 구독이 {active_subscriptions}개 있어 삭제할 수 없습니다."
            )
        
        db.delete(plan)
        db.commit()
        
        return {
            "success": True,
            "message": "요금제가 삭제되었습니다."
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting subscription plan: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/my-subscription")
async def get_my_subscription(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """현재 사용자의 구독 정보 조회"""
    try:
        if not current_user:
            return {
                "success": True,
                "data": None
            }
        
        # 활성 구독 조회
        subscription = db.query(UserSubscription).filter(
            UserSubscription.UserId == current_user.Id,
            UserSubscription.Status == "active"
        ).order_by(UserSubscription.StartDate.desc()).first()
        
        if not subscription:
            return {
                "success": True,
                "data": None
            }
        
        # 요금제 정보 조회
        plan = db.query(SubscriptionPlan).filter(
            SubscriptionPlan.Id == subscription.PlanId
        ).first()
        
        if not plan:
            return {
                "success": True,
                "data": None
            }
        
        return {
            "success": True,
            "data": {
                "subscription": {
                    "id": subscription.Id,
                    "status": subscription.Status,
                    "start_date": subscription.StartDate.isoformat() if subscription.StartDate else None,
                    "end_date": subscription.EndDate.isoformat() if subscription.EndDate else None,
                    "auto_renewal": subscription.AutoRenewal,
                },
                "plan": {
                    "id": plan.Id,
                    "plan_name": plan.PlanName,
                    "plan_code": plan.PlanCode,
                    "description": plan.Description,
                    "price": float(plan.Price) if plan.Price else 0,
                    "billing_cycle": plan.BillingCycle,
                    "max_users": plan.MaxUsers,
                    "max_products": plan.MaxProducts,
                    "max_crawling_jobs": plan.MaxCrawlingJobs,
                    "max_marketplaces": plan.MaxMarketplaces,
                    "features": plan.Features,
                }
            }
        }
    except Exception as e:
        logger.error(f"Error fetching my subscription: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ========== 결제 관리 API ==========

class PaymentCreate(BaseModel):
    """결제 생성 DTO"""
    subscription_id: int
    payment_method: str
    amount: float
    currency: str = "KRW"
    due_date: Optional[datetime] = None
    transaction_id: Optional[str] = None
    receipt_number: Optional[str] = None
    payment_gateway: Optional[str] = None
    payment_details: Optional[str] = None
    notes: Optional[str] = None

class PaymentUpdate(BaseModel):
    """결제 수정 DTO"""
    payment_status: Optional[str] = None
    payment_date: Optional[datetime] = None
    transaction_id: Optional[str] = None
    receipt_number: Optional[str] = None
    payment_details: Optional[str] = None
    failure_reason: Optional[str] = None
    refund_amount: Optional[float] = None
    refund_date: Optional[datetime] = None
    refund_reason: Optional[str] = None
    notes: Optional[str] = None

@app.get("/api/payments")
async def get_payments(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user_id: Optional[int] = None,
    subscription_id: Optional[int] = None,
    payment_status: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    sort_by: str = "CreatedAt",
    sort_order: str = "desc",
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """결제 내역 목록 조회"""
    try:
        query = db.query(Payment)
        
        # 권한 체크: 관리자가 아니면 자신의 결제만 조회
        if not current_user or not is_admin_user(current_user, db):
            if current_user:
                query = query.filter(Payment.UserId == current_user.Id)
            else:
                raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        # 필터 조건
        if user_id:
            query = query.filter(Payment.UserId == user_id)
        if subscription_id:
            query = query.filter(Payment.SubscriptionId == subscription_id)
        if payment_status:
            query = query.filter(Payment.PaymentStatus == payment_status)
        if start_date:
            try:
                start_dt = datetime.fromisoformat(start_date.replace('Z', '+00:00'))
                query = query.filter(Payment.CreatedAt >= start_dt)
            except:
                pass
        if end_date:
            try:
                end_dt = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
                query = query.filter(Payment.CreatedAt <= end_dt)
            except:
                pass
        
        # 정렬
        sort_column = getattr(Payment, sort_by, Payment.CreatedAt)
        if sort_order.lower() == "asc":
            query = query.order_by(sort_column.asc())
        else:
            query = query.order_by(sort_column.desc())
        
        # 총 개수
        total_count = query.count()
        
        # 페이징
        offset = (page - 1) * page_size
        items = query.offset(offset).limit(page_size).all()
        
        # 응답 데이터 변환
        data = []
        for payment in items:
            # 사용자 정보 조회
            user = db.query(User).filter(User.Id == payment.UserId).first()
            # 요금제 정보 조회
            plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.Id == payment.PlanId).first()
            
            data.append({
                "id": payment.Id,
                "subscription_id": payment.SubscriptionId,
                "user_id": payment.UserId,
                "user_name": user.Name if user else None,
                "user_email": user.Email if user else None,
                "plan_id": payment.PlanId,
                "plan_name": plan.PlanName if plan else None,
                "payment_method": payment.PaymentMethod,
                "payment_status": payment.PaymentStatus,
                "amount": float(payment.Amount) if payment.Amount else 0,
                "currency": payment.Currency,
                "payment_date": payment.PaymentDate.isoformat() if payment.PaymentDate else None,
                "due_date": payment.DueDate.isoformat() if payment.DueDate else None,
                "transaction_id": payment.TransactionId,
                "receipt_number": payment.ReceiptNumber,
                "payment_gateway": payment.PaymentGateway,
                "payment_details": payment.PaymentDetails,
                "failure_reason": payment.FailureReason,
                "refund_amount": float(payment.RefundAmount) if payment.RefundAmount else None,
                "refund_date": payment.RefundDate.isoformat() if payment.RefundDate else None,
                "refund_reason": payment.RefundReason,
                "notes": payment.Notes,
                "created_at": payment.CreatedAt.isoformat() if payment.CreatedAt else None,
                "updated_at": payment.UpdatedAt.isoformat() if payment.UpdatedAt else None,
            })
        
        return {
            "success": True,
            "data": {
                "items": data,
                "total_count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": (total_count + page_size - 1) // page_size,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting payments: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/payments/sse")
async def get_payments_sse(
    request: FastAPIRequest,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user_id: Optional[int] = None,
    subscription_id: Optional[int] = None,
    payment_status: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    sort_by: str = Query("CreatedAt", regex="^(Id|UserId|PlanId|PaymentMethod|PaymentStatus|Amount|PaymentDate|CreatedAt)$"),
    sort_order: str = Query("desc", regex="^(asc|desc)$"),
    token: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db)
):
    """결제 내역 목록 SSE 스트리밍 (실시간 업데이트)"""
    # 초기 인증 처리 (Request 헤더 또는 쿼리 파라미터에서 토큰 읽기)
    current_user = None
    auth_token = None
    
    # 쿼리 파라미터에서 토큰 확인 (EventSource는 헤더를 설정할 수 없음)
    if token:
        auth_token = token
    else:
        # 헤더에서 토큰 확인
        auth_header = request.headers.get("authorization") or authorization
        if auth_header and auth_header.startswith("Bearer "):
            auth_token = auth_header.replace("Bearer ", "")
    
    if auth_token:
        try:
            from utils.jwt import verify_token
            payload = verify_token(auth_token)
            if payload and payload.get("type") == "access":
                user_id_from_token = int(payload.get("sub"))
                current_user = db.query(User).filter(User.Id == user_id_from_token).first()
        except:
            pass
    
    async def event_generator():
        last_update_time = datetime.now()
        last_payment_ids = set()
        
        try:
            while True:
                # 클라이언트 연결 확인
                try:
                    if await request.is_disconnected():
                        logger.info("SSE 클라이언트 연결 끊김 (결제 내역)")
                        break
                except (asyncio.CancelledError, RuntimeError):
                    logger.info("SSE 연결 확인 중 취소됨 (결제 내역)")
                    break
                
                # 데이터베이스 세션 생성
                db: Session = next(get_db())
                try:
                    query = db.query(Payment)
                    
                    # 권한 체크: 관리자가 아니면 자신의 결제만 조회
                    if not current_user or not is_admin_user(current_user, db):
                        if current_user:
                            query = query.filter(Payment.UserId == current_user.Id)
                        else:
                            error_data = {
                                "success": False,
                                "error": "인증이 필요합니다."
                            }
                            yield f"data: {json.dumps(error_data, ensure_ascii=False)}\n\n"
                            break
                    
                    # 필터 조건
                    if user_id:
                        query = query.filter(Payment.UserId == user_id)
                    if subscription_id:
                        query = query.filter(Payment.SubscriptionId == subscription_id)
                    if payment_status:
                        query = query.filter(Payment.PaymentStatus == payment_status)
                    if start_date:
                        try:
                            start_dt = datetime.fromisoformat(start_date.replace('Z', '+00:00'))
                            query = query.filter(Payment.CreatedAt >= start_dt)
                        except:
                            pass
                    if end_date:
                        try:
                            end_dt = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
                            query = query.filter(Payment.CreatedAt <= end_dt)
                        except:
                            pass
                    
                    # 정렬
                    sort_column = getattr(Payment, sort_by, Payment.CreatedAt)
                    if sort_order.lower() == "asc":
                        query = query.order_by(sort_column.asc())
                    else:
                        query = query.order_by(sort_column.desc())
                    
                    # 총 개수
                    total_count = query.count()
                    
                    # 페이징
                    offset = (page - 1) * page_size
                    items = query.offset(offset).limit(page_size).all()
                    
                    # 현재 결제 ID 집합
                    current_payment_ids = {p.Id for p in items}
                    
                    # 변경사항 확인
                    has_changes = (
                        current_payment_ids != last_payment_ids or
                        any(
                            (p.CreatedAt and p.CreatedAt > last_update_time) or
                            (p.UpdatedAt and p.UpdatedAt > last_update_time)
                            for p in items
                        )
                    )
                    
                    if has_changes:
                        # 사용자 및 요금제 정보 조회
                        user_ids = {p.UserId for p in items}
                        plan_ids = {p.PlanId for p in items}
                        users = {u.Id: u for u in db.query(User).filter(User.Id.in_(user_ids)).all()}
                        plans = {p.Id: p for p in db.query(SubscriptionPlan).filter(SubscriptionPlan.Id.in_(plan_ids)).all()}
                        
                        # 응답 데이터 변환
                        data_items = []
                        for payment in items:
                            user = users.get(payment.UserId)
                            plan = plans.get(payment.PlanId)
                            
                            data_items.append({
                                "id": payment.Id,
                                "subscription_id": payment.SubscriptionId,
                                "user_id": payment.UserId,
                                "user_name": user.Name if user else None,
                                "user_email": user.Email if user else None,
                                "plan_id": payment.PlanId,
                                "plan_name": plan.PlanName if plan else None,
                                "payment_method": payment.PaymentMethod,
                                "payment_status": payment.PaymentStatus,
                                "amount": float(payment.Amount) if payment.Amount else 0,
                                "currency": payment.Currency,
                                "payment_date": payment.PaymentDate.isoformat() if payment.PaymentDate else None,
                                "due_date": payment.DueDate.isoformat() if payment.DueDate else None,
                                "transaction_id": payment.TransactionId,
                                "receipt_number": payment.ReceiptNumber,
                                "payment_gateway": payment.PaymentGateway,
                                "payment_details": payment.PaymentDetails,
                                "failure_reason": payment.FailureReason,
                                "refund_amount": float(payment.RefundAmount) if payment.RefundAmount else None,
                                "refund_date": payment.RefundDate.isoformat() if payment.RefundDate else None,
                                "refund_reason": payment.RefundReason,
                                "notes": payment.Notes,
                                "created_at": payment.CreatedAt.isoformat() if payment.CreatedAt else None,
                                "updated_at": payment.UpdatedAt.isoformat() if payment.UpdatedAt else None,
                            })
                        
                        data = {
                            "success": True,
                            "data": {
                                "items": data_items,
                                "total_count": total_count,
                                "page": page,
                                "page_size": page_size,
                                "total_pages": (total_count + page_size - 1) // page_size,
                            }
                        }
                        
                        yield f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
                        
                        last_update_time = datetime.now()
                        last_payment_ids = current_payment_ids
                    else:
                        # 하트비트 전송
                        yield f"data: {json.dumps({'type': 'heartbeat', 'timestamp': datetime.now().isoformat()}, ensure_ascii=False)}\n\n"
                    
                except Exception as e:
                    logger.error(f"SSE 데이터 조회 오류: {str(e)}")
                    error_data = {
                        "success": False,
                        "error": str(e)
                    }
                    yield f"data: {json.dumps(error_data, ensure_ascii=False)}\n\n"
                finally:
                    db.close()
                
                # 2초마다 체크
                try:
                    await asyncio.sleep(2)
                except asyncio.CancelledError:
                    logger.info("SSE 연결 취소됨 (결제 내역)")
                    break
                
        except asyncio.CancelledError:
            logger.info("SSE 연결 종료 (결제 내역)")
        except Exception as e:
            logger.error(f"SSE 스트림 오류 (결제 내역): {str(e)}")
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )

@app.get("/api/payments/{payment_id}")
async def get_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """결제 내역 상세 조회"""
    try:
        payment = db.query(Payment).filter(Payment.Id == payment_id).first()
        if not payment:
            raise HTTPException(status_code=404, detail="결제 내역을 찾을 수 없습니다.")
        
        # 권한 체크: 관리자가 아니면 자신의 결제만 조회
        if not current_user or not is_admin_user(current_user, db):
            if current_user and payment.UserId != current_user.Id:
                raise HTTPException(status_code=403, detail="권한이 없습니다.")
            elif not current_user:
                raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        # 사용자 정보 조회
        user = db.query(User).filter(User.Id == payment.UserId).first()
        # 요금제 정보 조회
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.Id == payment.PlanId).first()
        # 구독 정보 조회
        subscription = db.query(UserSubscription).filter(UserSubscription.Id == payment.SubscriptionId).first()
        
        return {
            "success": True,
            "data": {
                "id": payment.Id,
                "subscription_id": payment.SubscriptionId,
                "subscription_status": subscription.Status if subscription else None,
                "user_id": payment.UserId,
                "user_name": user.Name if user else None,
                "user_email": user.Email if user else None,
                "plan_id": payment.PlanId,
                "plan_name": plan.PlanName if plan else None,
                "plan_code": plan.PlanCode if plan else None,
                "payment_method": payment.PaymentMethod,
                "payment_status": payment.PaymentStatus,
                "amount": float(payment.Amount) if payment.Amount else 0,
                "currency": payment.Currency,
                "payment_date": payment.PaymentDate.isoformat() if payment.PaymentDate else None,
                "due_date": payment.DueDate.isoformat() if payment.DueDate else None,
                "transaction_id": payment.TransactionId,
                "receipt_number": payment.ReceiptNumber,
                "payment_gateway": payment.PaymentGateway,
                "payment_details": payment.PaymentDetails,
                "failure_reason": payment.FailureReason,
                "refund_amount": float(payment.RefundAmount) if payment.RefundAmount else None,
                "refund_date": payment.RefundDate.isoformat() if payment.RefundDate else None,
                "refund_reason": payment.RefundReason,
                "notes": payment.Notes,
                "created_at": payment.CreatedAt.isoformat() if payment.CreatedAt else None,
                "updated_at": payment.UpdatedAt.isoformat() if payment.UpdatedAt else None,
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting payment: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/payments")
async def create_payment(
    payment_data: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """결제 내역 생성"""
    try:
        # 구독 정보 확인
        subscription = db.query(UserSubscription).filter(
            UserSubscription.Id == payment_data.subscription_id
        ).first()
        if not subscription:
            raise HTTPException(status_code=404, detail="구독 정보를 찾을 수 없습니다.")
        
        # 권한 체크: 관리자가 아니면 자신의 구독만 결제 생성 가능
        if not current_user or not is_admin_user(current_user, db):
            if current_user and subscription.UserId != current_user.Id:
                raise HTTPException(status_code=403, detail="권한이 없습니다.")
            elif not current_user:
                raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        # 요금제 정보 확인
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.Id == subscription.PlanId).first()
        if not plan:
            raise HTTPException(status_code=404, detail="요금제 정보를 찾을 수 없습니다.")
        
        new_payment = Payment(
            SubscriptionId=payment_data.subscription_id,
            UserId=subscription.UserId,
            PlanId=subscription.PlanId,
            PaymentMethod=payment_data.payment_method,
            PaymentStatus="pending",
            Amount=payment_data.amount,
            Currency=payment_data.currency,
            DueDate=payment_data.due_date,
            TransactionId=payment_data.transaction_id,
            ReceiptNumber=payment_data.receipt_number,
            PaymentGateway=payment_data.payment_gateway,
            PaymentDetails=payment_data.payment_details,
            Notes=payment_data.notes,
        )
        
        db.add(new_payment)
        db.commit()
        db.refresh(new_payment)
        
        return {
            "success": True,
            "data": {
                "id": new_payment.Id,
                "subscription_id": new_payment.SubscriptionId,
                "user_id": new_payment.UserId,
                "plan_id": new_payment.PlanId,
                "payment_method": new_payment.PaymentMethod,
                "payment_status": new_payment.PaymentStatus,
                "amount": float(new_payment.Amount) if new_payment.Amount else 0,
                "currency": new_payment.Currency,
                "created_at": new_payment.CreatedAt.isoformat() if new_payment.CreatedAt else None,
            },
            "message": "결제 내역이 생성되었습니다."
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating payment: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/api/payments/{payment_id}")
async def update_payment(
    payment_id: int,
    payment_data: PaymentUpdate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """결제 내역 수정"""
    try:
        payment = db.query(Payment).filter(Payment.Id == payment_id).first()
        if not payment:
            raise HTTPException(status_code=404, detail="결제 내역을 찾을 수 없습니다.")
        
        # 권한 체크: 관리자만 수정 가능
        if not current_user or not is_admin_user(current_user, db):
            raise HTTPException(status_code=403, detail="관리자만 결제 내역을 수정할 수 있습니다.")
        
        # 결제 상태 업데이트
        if payment_data.payment_status is not None:
            payment.PaymentStatus = payment_data.payment_status
            # 결제 완료 시 결제일시 설정
            if payment_data.payment_status == "completed" and not payment.PaymentDate:
                payment.PaymentDate = payment_data.payment_date or datetime.now()
                # 구독 정보 업데이트
                subscription = db.query(UserSubscription).filter(
                    UserSubscription.Id == payment.SubscriptionId
                ).first()
                if subscription:
                    subscription.LastPaymentDate = payment.PaymentDate
                    subscription.NextPaymentDate = payment.DueDate
                    db.commit()
        
        if payment_data.payment_date is not None:
            payment.PaymentDate = payment_data.payment_date
        if payment_data.transaction_id is not None:
            payment.TransactionId = payment_data.transaction_id
        if payment_data.receipt_number is not None:
            payment.ReceiptNumber = payment_data.receipt_number
        if payment_data.payment_details is not None:
            payment.PaymentDetails = payment_data.payment_details
        if payment_data.failure_reason is not None:
            payment.FailureReason = payment_data.failure_reason
        if payment_data.refund_amount is not None:
            payment.RefundAmount = payment_data.refund_amount
        if payment_data.refund_date is not None:
            payment.RefundDate = payment_data.refund_date
        if payment_data.refund_reason is not None:
            payment.RefundReason = payment_data.refund_reason
        if payment_data.notes is not None:
            payment.Notes = payment_data.notes
        
        payment.UpdatedAt = datetime.now()
        db.commit()
        db.refresh(payment)
        
        return {
            "success": True,
            "data": {
                "id": payment.Id,
                "payment_status": payment.PaymentStatus,
                "payment_date": payment.PaymentDate.isoformat() if payment.PaymentDate else None,
                "updated_at": payment.UpdatedAt.isoformat() if payment.UpdatedAt else None,
            },
            "message": "결제 내역이 수정되었습니다."
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error updating payment: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/payments/{payment_id}")
async def delete_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """결제 내역 삭제"""
    try:
        payment = db.query(Payment).filter(Payment.Id == payment_id).first()
        if not payment:
            raise HTTPException(status_code=404, detail="결제 내역을 찾을 수 없습니다.")
        
        # 권한 체크: 관리자만 삭제 가능
        if not current_user or not is_admin_user(current_user, db):
            raise HTTPException(status_code=403, detail="관리자만 결제 내역을 삭제할 수 있습니다.")
        
        db.delete(payment)
        db.commit()
        
        return {
            "success": True,
            "message": "결제 내역이 삭제되었습니다."
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting payment: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.on_event("startup")
async def startup_event():
    """앱 시작 시 백그라운드 스케줄러 시작"""
    logger.info("백그라운드 스케줄러 시작 중...")
    # 스케줄러 시작 및 등록
    scheduler_ids = scheduler_service.start()
    logger.info("백그라운드 스케줄러 시작 완료")
    
    # 서버가 완전히 시작된 후 최초 실행을 위해 백그라운드 태스크로 실행
    if scheduler_ids:
        import asyncio
        async def run_initial_executions_delayed():
            # 서버가 완전히 시작될 때까지 약간 대기
            await asyncio.sleep(2)
            logger.info("스케줄러 최초 실행 시작...")
            try:
                await scheduler_service.run_initial_executions(scheduler_ids)
                logger.info("스케줄러 최초 실행 완료")
            except Exception as e:
                logger.error(f"스케줄러 최초 실행 실패: {e}")
                import traceback
                traceback.print_exc()
        
        # 백그라운드 태스크로 실행 (서버 시작을 블로킹하지 않음)
        asyncio.create_task(run_initial_executions_delayed())

@app.on_event("shutdown")
async def shutdown_event():
    """앱 종료 시 백그라운드 스케줄러 종료"""
    logger.info("백그라운드 스케줄러 종료 중...")
    scheduler_service.shutdown()
    logger.info("백그라운드 스케줄러 종료 완료")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8001,
        log_config={
            "version": 1,
            "disable_existing_loggers": False,
            "formatters": {
                "default": {
                    "format": "%(asctime)s - %(name)s - %(levelname)s - %(message)s",
                    "datefmt": "%Y-%m-%d %H:%M:%S"
                },
                "access": {
                    "format": "%(asctime)s - %(name)s - %(levelname)s - %(message)s",
                    "datefmt": "%Y-%m-%d %H:%M:%S"
                }
            },
            "handlers": {
                "default": {
                    "formatter": "default",
                    "class": "logging.StreamHandler",
                    "stream": "ext://sys.stdout"
                },
                "access": {
                    "formatter": "access",
                    "class": "logging.StreamHandler",
                    "stream": "ext://sys.stdout"
                }
            },
            "loggers": {
                "uvicorn": {
                    "handlers": ["default"],
                    "level": "INFO"
                },
                "uvicorn.error": {
                    "handlers": ["default"],
                    "level": "INFO"
                },
                "uvicorn.access": {
                    "handlers": ["access"],
                    "level": "INFO"
                }
            }
        }
    )



