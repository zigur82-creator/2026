"""
인증 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Header, Query
from sqlalchemy.orm import Session
from typing import Optional
import logging

from database import get_db
from models import User, UserRole, GroupRoleAssignment, Role, RolePagePermission, PagePermission
from services.auth_service import AuthService, UserCreate, UserLogin
from schemas import RefreshTokenRequest, CheckPagePermissionRequest
from dependencies import get_current_user, get_role_priority, get_highest_priority_role
from utils.jwt import verify_token

logger = logging.getLogger(__name__)

router = APIRouter()
auth_service = AuthService()


@router.post("/signup", response_model=dict)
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


@router.post("/login", response_model=dict)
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


@router.post("/refresh", response_model=dict)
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


@router.post("/logout")
async def logout():
    """로그아웃 (클라이언트에서 토큰 삭제)"""
    return {"message": "로그아웃되었습니다."}


@router.get("/permissions")
async def get_user_permissions(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db)
):
    """사용자 권한 조회 (가장 높은 우선순위 역할의 권한만 반환)"""
    try:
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


@router.post("/check-page-permission")
async def check_page_permission(
    request: CheckPagePermissionRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db)
):
    """페이지 접근 권한 체크"""
    try:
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


@router.get("/pages")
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

