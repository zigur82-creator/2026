"""
쿠팡 API 공통 유틸리티
"""
import hmac
import hashlib
import logging
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger(__name__)


class CoupangAPIUtils:
    """쿠팡 API 공통 유틸리티 클래스"""
    
    @staticmethod
    def generate_hmac_signature(
        method: str,
        path: str,
        query: str,
        body: Optional[bytes],
        access_key: str,
        secret_key: str,
        debug: bool = False
    ) -> str:
        """
        쿠팡 API용 HMAC 서명 생성
        
        Args:
            method: HTTP 메서드 (GET, POST, PUT, DELETE, PATCH)
            path: API 경로 (예: /v2/providers/openapi/apis/api/v5/vendors/A01300876/outboundShippingCenters)
            query: 쿼리 문자열 (없으면 빈 문자열)
            body: 요청 본문 (POST/PUT/PATCH의 경우, bytes) - 쿠팡 API는 Body를 서명에 포함하지 않음
            access_key: 쿠팡 API Access Key
            secret_key: 쿠팡 API Secret Key
            debug: 디버그 로그 출력 여부
        
        Returns:
            Authorization 헤더 값
        """
        # datetime 생성 (yyMMddTHHmmssZ 형식, UTC)
        now = datetime.now(timezone.utc)
        datetime_str = now.strftime("%y%m%dT%H%M%SZ")
        
        # message 생성: datetime + method + path + query
        # 쿠팡 API 예제 기준: Body는 서명에 포함하지 않음
        query_str = query if query else ""
        message = datetime_str + method.upper() + path + query_str
        
        # 디버깅: message 로그 출력
        if debug:
            print(f"[HMAC 서명 생성] datetime: {datetime_str}")
            print(f"[HMAC 서명 생성] method: {method.upper()}")
            print(f"[HMAC 서명 생성] path: {path}")
            print(f"[HMAC 서명 생성] query: {query_str or '(empty)'}")
            print(f"[HMAC 서명 생성] message: {message}")
        
        logger.debug(f"[HMAC 서명 생성] datetime: {datetime_str}, method: {method.upper()}, path: {path}, query: {query_str or '(empty)'}, message: {message}")
        
        # HMAC-SHA256으로 signature 생성
        signature = hmac.new(
            secret_key.encode('utf-8'),
            message.encode('utf-8'),
            hashlib.sha256
        ).hexdigest()
        
        # Authorization 헤더 생성
        authorization = f"CEA algorithm=HmacSHA256, access-key={access_key}, signed-date={datetime_str}, signature={signature}"
        
        if debug:
            print(f"[HMAC 서명 생성] signature: {signature}")
            print(f"[HMAC 서명 생성] authorization: {authorization}")
        
        logger.debug(f"[HMAC 서명 생성] signature: {signature}, authorization: {authorization[:100]}...")
        
        return authorization
    
    @staticmethod
    def build_authorization_header(
        method: str,
        path: str,
        query: str,
        access_key: str,
        secret_key: str,
        debug: bool = False
    ) -> dict:
        """
        쿠팡 API용 Authorization 헤더를 포함한 헤더 딕셔너리 생성
        
        Args:
            method: HTTP 메서드
            path: API 경로
            query: 쿼리 문자열
            access_key: 쿠팡 API Access Key
            secret_key: 쿠팡 API Secret Key
            debug: 디버그 로그 출력 여부
        
        Returns:
            헤더 딕셔너리 (Authorization 포함)
        """
        authorization = CoupangAPIUtils.generate_hmac_signature(
            method=method,
            path=path,
            query=query,
            body=None,
            access_key=access_key,
            secret_key=secret_key,
            debug=debug
        )
        
        return {
            "Authorization": authorization,
            "Content-Type": "application/json;charset=UTF-8"
        }









