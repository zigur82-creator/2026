"""
공통 의존성 함수들
"""
from fastapi import Header, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
import logging

from database import get_db
from models import User, UserRole, GroupRoleAssignment, Role
from utils.jwt import verify_token

logger = logging.getLogger(__name__)


def get_current_user(
    authorization: Optional[str] = Header(None), 
    db: Session = Depends(get_db)
) -> Optional[User]:
    """현재 사용자 조회 (토큰에서)"""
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


def require_admin(
    current_user: Optional[User] = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> User:
    """관리자 권한이 필요한 엔드포인트용 의존성"""
    if not current_user:
        raise HTTPException(status_code=401, detail="인증이 필요합니다.")
    
    if not is_admin_user(current_user, db):
        raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")
    
    return current_user


def require_auth(
    current_user: Optional[User] = Depends(get_current_user)
) -> User:
    """인증이 필요한 엔드포인트용 의존성"""
    if not current_user:
        raise HTTPException(status_code=401, detail="인증이 필요합니다.")
    
    return current_user

