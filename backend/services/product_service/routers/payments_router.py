"""
결제 라우터
"""
from fastapi import APIRouter, HTTPException, Depends, Query, Header, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime
import asyncio
import json
import logging

from database import get_db
from models import Payment, User, SubscriptionPlan, UserSubscription
from schemas import PaymentCreate, PaymentUpdate
from dependencies import get_current_user, is_admin_user
from utils.jwt import verify_token

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("")
async def get_payments(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user_id: Optional[int] = Query(None),
    subscription_id: Optional[int] = Query(None),
    payment_status: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    sort_by: str = "CreatedAt",
    sort_order: str = "desc",
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """결제 내역 목록 조회"""
    try:
        query = db.query(Payment)
        
        if not current_user or not is_admin_user(current_user, db):
            if current_user:
                query = query.filter(Payment.UserId == current_user.Id)
            else:
                raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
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
        
        sort_column = getattr(Payment, sort_by, Payment.CreatedAt)
        if sort_order.lower() == "asc":
            query = query.order_by(sort_column.asc())
        else:
            query = query.order_by(sort_column.desc())
        
        total_count = query.count()
        offset = (page - 1) * page_size
        items = query.offset(offset).limit(page_size).all()
        
        data = []
        for payment in items:
            user = db.query(User).filter(User.Id == payment.UserId).first()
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


@router.get("/sse")
async def get_payments_sse(
    request: Request,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user_id: Optional[int] = Query(None),
    subscription_id: Optional[int] = Query(None),
    payment_status: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    sort_by: str = Query("CreatedAt", pattern="^(Id|UserId|PlanId|PaymentMethod|PaymentStatus|Amount|PaymentDate|CreatedAt)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    token: Optional[str] = Query(None),
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db)
):
    """결제 내역 목록 SSE 스트리밍"""
    current_user = None
    auth_token = None
    
    if token:
        auth_token = token
    else:
        auth_header = request.headers.get("authorization") or authorization
        if auth_header and auth_header.startswith("Bearer "):
            auth_token = auth_header.replace("Bearer ", "")
    
    if auth_token:
        try:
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
                try:
                    if await request.is_disconnected():
                        logger.info("SSE 클라이언트 연결 끊김 (결제 내역)")
                        break
                except (asyncio.CancelledError, RuntimeError):
                    logger.info("SSE 연결 확인 중 취소됨 (결제 내역)")
                    break
                
                db: Session = next(get_db())
                try:
                    query = db.query(Payment)
                    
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
                    
                    sort_column = getattr(Payment, sort_by, Payment.CreatedAt)
                    if sort_order.lower() == "asc":
                        query = query.order_by(sort_column.asc())
                    else:
                        query = query.order_by(sort_column.desc())
                    
                    total_count = query.count()
                    offset = (page - 1) * page_size
                    items = query.offset(offset).limit(page_size).all()
                    
                    current_payment_ids = {p.Id for p in items}
                    
                    has_changes = (
                        current_payment_ids != last_payment_ids or
                        any(
                            (p.CreatedAt and p.CreatedAt > last_update_time) or
                            (p.UpdatedAt and p.UpdatedAt > last_update_time)
                            for p in items
                        )
                    )
                    
                    if has_changes:
                        user_ids = {p.UserId for p in items}
                        plan_ids = {p.PlanId for p in items}
                        users = {u.Id: u for u in db.query(User).filter(User.Id.in_(user_ids)).all()}
                        plans = {p.Id: p for p in db.query(SubscriptionPlan).filter(SubscriptionPlan.Id.in_(plan_ids)).all()}
                        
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


@router.get("/{payment_id}")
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
        
        if not current_user or not is_admin_user(current_user, db):
            if current_user and payment.UserId != current_user.Id:
                raise HTTPException(status_code=403, detail="권한이 없습니다.")
            elif not current_user:
                raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
        user = db.query(User).filter(User.Id == payment.UserId).first()
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.Id == payment.PlanId).first()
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


@router.post("")
async def create_payment(
    payment_data: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """결제 내역 생성"""
    try:
        subscription = db.query(UserSubscription).filter(
            UserSubscription.Id == payment_data.subscription_id
        ).first()
        if not subscription:
            raise HTTPException(status_code=404, detail="구독 정보를 찾을 수 없습니다.")
        
        if not current_user or not is_admin_user(current_user, db):
            if current_user and subscription.UserId != current_user.Id:
                raise HTTPException(status_code=403, detail="권한이 없습니다.")
            elif not current_user:
                raise HTTPException(status_code=401, detail="인증이 필요합니다.")
        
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


@router.put("/{payment_id}")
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
        
        if not current_user or not is_admin_user(current_user, db):
            raise HTTPException(status_code=403, detail="관리자만 결제 내역을 수정할 수 있습니다.")
        
        if payment_data.payment_status is not None:
            payment.PaymentStatus = payment_data.payment_status
            if payment_data.payment_status == "completed" and not payment.PaymentDate:
                payment.PaymentDate = payment_data.payment_date or datetime.now()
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


@router.delete("/{payment_id}")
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

