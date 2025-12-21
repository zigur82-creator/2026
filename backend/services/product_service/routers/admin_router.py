"""
관리자 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_, func
from typing import List, Optional
from datetime import datetime
import logging

from database import get_db
from models import (
    Role, UserRole, GroupRoleAssignment, RolePagePermission, PagePermission,
    Menu, User, UserGroup, MarketplaceSite, CrawlingSite, CrawledProduct,
    UserMarketplaceSetting
)
from schemas import (
    RoleCreate, RoleUpdate, RolePagePermissionUpdate, RoleUserUpdate,
    GroupRoleUpdate, SetAnonymousDefaultRoleRequest,
    MenuCreate, MenuUpdate,
    UserGroupCreate, UserGroupUpdate,
    UpdateUserStatusRequest, UpdateUserGroupRequest,
    MarketplaceSiteCreate, MarketplaceSiteUpdate,
    CrawlingSiteCreate, CrawlingSiteUpdate
)
from dependencies import get_current_user, get_role_priority, get_highest_priority_role

logger = logging.getLogger(__name__)

router = APIRouter()


# ========== Role API ==========

@router.get("/roles")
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


@router.get("/roles/{role_code}")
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


@router.post("/roles")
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


@router.put("/roles/{role_code}")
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


@router.delete("/roles/{role_code}")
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

@router.get("/roles/{role_code}/page-permissions")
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


@router.put("/roles/{role_code}/page-permissions")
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

@router.get("/roles/{role_code}/users")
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
            query = query.filter(
                or_(
                    func.lower(User.Email).like(search_pattern),
                    func.lower(User.Name).like(search_pattern)
                )
            )
        
        all_users = query.all()
        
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
        if any(keyword in error_str for keyword in ["connection", "database", "timeout", "network"]):
            raise HTTPException(status_code=503, detail=f"데이터베이스 연결 실패: {str(e)}")
        raise HTTPException(status_code=500, detail=f"서버 오류: {str(e)}")


@router.put("/roles/{role_code}/users")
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

@router.get("/roles/{role_code}/groups")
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


@router.put("/roles/{role_code}/groups")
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

@router.put("/roles/{role_code}/anonymous-default")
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


@router.get("/roles/{role_code}/anonymous-default")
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


@router.get("/menus")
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


@router.get("/menus/{menu_id}")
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


@router.post("/menus")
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
        existing_page_perm = db.query(PagePermission).filter(
            PagePermission.PagePath == menu_data.menu_key
        ).first()
        
        if not existing_page_perm:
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


@router.put("/menus/{menu_id}")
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
            
            if menu_data.parent_id != 0:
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
        
        # 중복 체크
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
            old_page_path = menu.MenuKey
        
        page_permission = db.query(PagePermission).filter(
            PagePermission.PagePath == (old_page_path if old_page_path else menu.MenuKey)
        ).first()
        
        if page_permission:
            if menu_data.menu_key is not None:
                page_permission.PagePath = menu_data.menu_key
            if menu_data.label is not None:
                page_permission.PageName = menu_data.label
            if menu_data.is_active is not None:
                page_permission.IsActive = menu_data.is_active
            page_permission.UpdatedAt = datetime.now()
        else:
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
    children = db.query(Menu).filter(Menu.ParentId == menu_id).all()
    
    for child in children:
        delete_menu_recursive(child.Id, db)
    
    menu = db.query(Menu).filter(Menu.Id == menu_id).first()
    if menu:
        db.delete(menu)


@router.delete("/menus/{menu_id}")
async def delete_menu(menu_id: int, db: Session = Depends(get_db)):
    """메뉴 삭제 (하위 메뉴 포함)"""
    try:
        menu = db.query(Menu).filter(Menu.Id == menu_id).first()
        if not menu:
            raise HTTPException(status_code=404, detail="메뉴를 찾을 수 없습니다.")
        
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

@router.get("/user-groups")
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
        
        group_user_counts = {}
        for group in groups:
            user_count = db.query(User).filter(User.GroupId == group.Id).count()
            group_user_counts[group.Id] = user_count
        
        unassigned_user_count = db.query(User).filter(User.GroupId.is_(None)).count()
        
        unassigned_group = {
            "id": 0,
            "group_name": "미지정",
            "description": "그룹이 할당되지 않은 사용자",
            "user_count": unassigned_user_count,
            "created_at": None,
            "updated_at": None,
        }
        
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


@router.get("/user-groups/{group_id}")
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


@router.post("/user-groups")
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


@router.put("/user-groups/{group_id}")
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


@router.delete("/user-groups/{group_id}")
async def delete_user_group(group_id: int, db: Session = Depends(get_db)):
    """사용자 그룹 삭제"""
    try:
        group = db.query(UserGroup).filter(UserGroup.Id == group_id).first()
        if not group:
            raise HTTPException(status_code=404, detail="사용자 그룹을 찾을 수 없습니다.")
        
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

@router.get("/users")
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
                    "username": user.Name,
                    "full_name": user.Name,
                    "phone": None,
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


@router.get("/users/{user_id}")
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


@router.put("/users/{user_id}/status")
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


@router.put("/users/{user_id}/group")
async def update_user_group_membership(user_id: int, group_data: UpdateUserGroupRequest, db: Session = Depends(get_db)):
    """사용자 그룹 변경"""
    try:
        user = db.query(User).filter(User.Id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
        
        if group_data.group_id is None or group_data.group_id == 0:
            user.GroupId = None
        else:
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

@router.get("/marketplace-sites")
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


@router.get("/marketplace-sites/{site_id}")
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


@router.post("/marketplace-sites")
async def create_marketplace_site(site_data: MarketplaceSiteCreate, db: Session = Depends(get_db)):
    """마켓플레이스 사이트 생성"""
    try:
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


@router.put("/marketplace-sites/{site_id}")
async def update_marketplace_site(site_id: int, site_data: MarketplaceSiteUpdate, db: Session = Depends(get_db)):
    """마켓플레이스 사이트 수정"""
    try:
        site = db.query(MarketplaceSite).filter(MarketplaceSite.Id == site_id).first()
        if not site:
            raise HTTPException(status_code=404, detail="마켓플레이스 사이트를 찾을 수 없습니다.")
        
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


@router.delete("/marketplace-sites/{site_id}")
async def delete_marketplace_site(site_id: int, db: Session = Depends(get_db)):
    """마켓플레이스 사이트 삭제"""
    try:
        site = db.query(MarketplaceSite).filter(MarketplaceSite.Id == site_id).first()
        if not site:
            raise HTTPException(status_code=404, detail="마켓플레이스 사이트를 찾을 수 없습니다.")
        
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

@router.get("/crawling-sites")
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


@router.get("/crawling-sites/{site_id}")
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


@router.post("/crawling-sites")
async def create_crawling_site(site_data: CrawlingSiteCreate, db: Session = Depends(get_db)):
    """크롤링 사이트 생성"""
    try:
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


@router.put("/crawling-sites/{site_id}")
async def update_crawling_site(site_id: int, site_data: CrawlingSiteUpdate, db: Session = Depends(get_db)):
    """크롤링 사이트 수정"""
    try:
        site = db.query(CrawlingSite).filter(CrawlingSite.Id == site_id).first()
        if not site:
            raise HTTPException(status_code=404, detail="크롤링 사이트를 찾을 수 없습니다.")
        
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


@router.delete("/crawling-sites/{site_id}")
async def delete_crawling_site(site_id: int, db: Session = Depends(get_db)):
    """크롤링 사이트 삭제"""
    try:
        site = db.query(CrawlingSite).filter(CrawlingSite.Id == site_id).first()
        if not site:
            raise HTTPException(status_code=404, detail="크롤링 사이트를 찾을 수 없습니다.")
        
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

