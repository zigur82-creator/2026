"""
인증 서비스
"""
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from datetime import datetime
from typing import Optional
from models import User
from utils.password import hash_password, verify_password
from utils.jwt import create_access_token, create_refresh_token, verify_token
from pydantic import BaseModel, EmailStr

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: int
    email: str
    name: str
    is_active: bool
    is_admin: bool
    created_at: datetime
    
    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserResponse

class AuthService:
    """인증 서비스"""
    
    @staticmethod
    def create_user(db: Session, user_data: UserCreate) -> User:
        """사용자를 생성합니다."""
        # 이메일 중복 확인
        existing_user = db.query(User).filter(User.Email == user_data.email).first()
        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="이미 등록된 이메일입니다."
            )
        
        # 비밀번호 해싱
        hashed_password = hash_password(user_data.password)
        
        # 사용자 생성 (기본적으로 미지정 그룹에 할당)
        user = User(
            Email=user_data.email,
            PasswordHash=hashed_password,
            Name=user_data.name,
            IsActive=True,
            GroupId=None  # 미지정 그룹
        )
        
        db.add(user)
        db.commit()
        db.refresh(user)
        
        return user
    
    @staticmethod
    def authenticate_user(db: Session, email: str, password: str) -> Optional[User]:
        """사용자 인증을 수행합니다."""
        user = db.query(User).filter(User.Email == email).first()
        
        if not user:
            return None
        
        if not verify_password(password, user.PasswordHash):
            return None
        
        if not user.IsActive:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="비활성화된 계정입니다."
            )
        
        # 마지막 로그인 시간 업데이트
        user.LastLoginAt = datetime.now()
        db.commit()
        
        return user
    
    @staticmethod
    def login(db: Session, login_data: UserLogin) -> TokenResponse:
        """로그인을 수행하고 토큰을 반환합니다."""
        user = AuthService.authenticate_user(db, login_data.email, login_data.password)
        
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="이메일 또는 비밀번호가 올바르지 않습니다."
            )
        
        # 관리자 역할 확인 (ADMIN 역할을 가진 사용자) - 개별 할당 + 그룹 할당 모두 확인
        from models import UserRole, GroupRoleAssignment, Role
        is_admin = False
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
        
        if role_ids:
            roles = db.query(Role).filter(Role.Id.in_(role_ids)).all()
            is_admin = any(role.RoleCode == 'ADMIN' for role in roles)
        
        # 토큰 생성
        token_data = {
            "sub": str(user.Id),
            "email": user.Email,
            "name": user.Name,
            "is_admin": is_admin
        }
        
        access_token = create_access_token(token_data)
        refresh_token = create_refresh_token(token_data)
        
        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            user=UserResponse(
                id=user.Id,
                email=user.Email,
                name=user.Name,
                is_active=user.IsActive,
                is_admin=is_admin,
                created_at=user.CreatedAt
            )
        )
    
    @staticmethod
    def get_user_by_id(db: Session, user_id: int) -> Optional[User]:
        """사용자 ID로 사용자를 조회합니다."""
        return db.query(User).filter(User.Id == user_id).first()
    
    @staticmethod
    def get_user_by_email(db: Session, email: str) -> Optional[User]:
        """이메일로 사용자를 조회합니다."""
        return db.query(User).filter(User.Email == email).first()
    
    @staticmethod
    def verify_access_token(token: str) -> Optional[dict]:
        """액세스 토큰을 검증합니다."""
        payload = verify_token(token)
        if payload and payload.get("type") == "access":
            return payload
        return None
    
    @staticmethod
    def is_admin(db: Session, user: User) -> bool:
        """사용자가 관리자 권한을 가지고 있는지 확인합니다."""
        if not user:
            return False
        
        from models import UserRole, GroupRoleAssignment, Role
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
        
        if role_ids:
            roles = db.query(Role).filter(Role.Id.in_(role_ids)).all()
            return any(role.RoleCode == 'ADMIN' for role in roles)
        
        return False
    
    @staticmethod
    def refresh_access_token(db: Session, refresh_token: str) -> TokenResponse:
        """리프레시 토큰으로 새로운 액세스 토큰을 발급합니다."""
        payload = verify_token(refresh_token)
        
        if not payload or payload.get("type") != "refresh":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="유효하지 않은 리프레시 토큰입니다."
            )
        
        user_id = int(payload.get("sub"))
        user = AuthService.get_user_by_id(db, user_id)
        
        if not user or not user.IsActive:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="사용자를 찾을 수 없거나 비활성화된 계정입니다."
            )
        
        # 관리자 역할 확인 (ADMIN 역할을 가진 사용자) - 개별 할당 + 그룹 할당 모두 확인
        from models import UserRole, GroupRoleAssignment, Role
        is_admin = False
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
        
        if role_ids:
            roles = db.query(Role).filter(Role.Id.in_(role_ids)).all()
            is_admin = any(role.RoleCode == 'ADMIN' for role in roles)
        
        # 새로운 토큰 생성
        token_data = {
            "sub": str(user.Id),
            "email": user.Email,
            "name": user.Name,
            "is_admin": is_admin
        }
        
        access_token = create_access_token(token_data)
        new_refresh_token = create_refresh_token(token_data)
        
        return TokenResponse(
            access_token=access_token,
            refresh_token=new_refresh_token,
            user=UserResponse(
                id=user.Id,
                email=user.Email,
                name=user.Name,
                is_active=user.IsActive,
                is_admin=is_admin,
                created_at=user.CreatedAt
            )
        )



