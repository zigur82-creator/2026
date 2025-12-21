"""
서비스 간 통신 클라이언트
표준화된 서비스 간 통신을 위한 클라이언트
"""
import httpx
import logging
from typing import Optional, Dict, Any, List
from datetime import datetime, timedelta

from .exceptions import (
    ServiceUnavailableException,
    ServiceTimeoutException,
    ServiceCommunicationException
)

logger = logging.getLogger(__name__)


class ServiceClient:
    """서비스 간 통신 클라이언트"""
    
    def __init__(
        self,
        base_url: str,
        service_name: str,
        timeout: float = 30.0,
        retry_count: int = 3,
        retry_delay: float = 1.0
    ):
        """
        Args:
            base_url: 서비스 기본 URL
            service_name: 서비스 이름 (로깅용)
            timeout: 요청 타임아웃 (초)
            retry_count: 재시도 횟수
            retry_delay: 재시도 지연 시간 (초)
        """
        self.base_url = base_url.rstrip('/')
        self.service_name = service_name
        self.timeout = timeout
        self.retry_count = retry_count
        self.retry_delay = retry_delay
    
    async def _request(
        self,
        method: str,
        path: str,
        headers: Optional[Dict[str, str]] = None,
        params: Optional[Dict[str, Any]] = None,
        json_data: Optional[Dict[str, Any]] = None,
        **kwargs
    ) -> httpx.Response:
        """HTTP 요청 실행 (재시도 로직 포함)"""
        url = f"{self.base_url}{path}"
        headers = headers or {}
        
        last_exception = None
        for attempt in range(self.retry_count):
            try:
                async with httpx.AsyncClient(timeout=self.timeout) as client:
                    response = await client.request(
                        method=method,
                        url=url,
                        headers=headers,
                        params=params,
                        json=json_data,
                        **kwargs
                    )
                    
                    logger.info(
                        f"[{self.service_name}] {method} {path} - "
                        f"Status: {response.status_code} (Attempt: {attempt + 1})"
                    )
                    
                    return response
                    
            except httpx.TimeoutException as e:
                last_exception = e
                logger.warning(
                    f"[{self.service_name}] Timeout on {method} {path} "
                    f"(Attempt: {attempt + 1}/{self.retry_count})"
                )
                if attempt < self.retry_count - 1:
                    await asyncio.sleep(self.retry_delay * (attempt + 1))
                else:
                    raise ServiceTimeoutException(self.service_name, self.timeout)
                    
            except httpx.RequestError as e:
                last_exception = e
                logger.error(
                    f"[{self.service_name}] Request error on {method} {path}: {str(e)} "
                    f"(Attempt: {attempt + 1}/{self.retry_count})"
                )
                if attempt < self.retry_count - 1:
                    await asyncio.sleep(self.retry_delay * (attempt + 1))
                else:
                    raise ServiceCommunicationException(self.service_name, e)
        
        # 모든 재시도 실패
        if last_exception:
            raise ServiceCommunicationException(self.service_name, last_exception)
        else:
            raise ServiceUnavailableException(self.service_name)
    
    async def get(
        self,
        path: str,
        headers: Optional[Dict[str, str]] = None,
        params: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """GET 요청"""
        response = await self._request("GET", path, headers=headers, params=params)
        response.raise_for_status()
        return response.json()
    
    async def post(
        self,
        path: str,
        json_data: Optional[Dict[str, Any]] = None,
        headers: Optional[Dict[str, str]] = None,
        params: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """POST 요청"""
        response = await self._request(
            "POST", path, headers=headers, params=params, json_data=json_data
        )
        response.raise_for_status()
        return response.json()
    
    async def put(
        self,
        path: str,
        json_data: Optional[Dict[str, Any]] = None,
        headers: Optional[Dict[str, str]] = None,
        params: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """PUT 요청"""
        response = await self._request(
            "PUT", path, headers=headers, params=params, json_data=json_data
        )
        response.raise_for_status()
        return response.json()
    
    async def delete(
        self,
        path: str,
        headers: Optional[Dict[str, str]] = None,
        params: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """DELETE 요청"""
        response = await self._request("DELETE", path, headers=headers, params=params)
        response.raise_for_status()
        return response.json()
    
    async def patch(
        self,
        path: str,
        json_data: Optional[Dict[str, Any]] = None,
        headers: Optional[Dict[str, str]] = None,
        params: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """PATCH 요청"""
        response = await self._request(
            "PATCH", path, headers=headers, params=params, json_data=json_data
        )
        response.raise_for_status()
        return response.json()
    
    async def health_check(self) -> bool:
        """서비스 헬스체크"""
        try:
            response = await self._request("GET", "/health")
            return response.status_code == 200
        except Exception as e:
            logger.error(f"[{self.service_name}] Health check failed: {str(e)}")
            return False


# 서비스별 클라이언트 팩토리
class ServiceClientFactory:
    """서비스 클라이언트 팩토리"""
    
    _clients: Dict[str, ServiceClient] = {}
    
    @classmethod
    def get_client(
        cls,
        service_name: str,
        base_url: str,
        timeout: float = 30.0
    ) -> ServiceClient:
        """서비스 클라이언트 가져오기 (싱글톤)"""
        if service_name not in cls._clients:
            cls._clients[service_name] = ServiceClient(
                base_url=base_url,
                service_name=service_name,
                timeout=timeout
            )
        return cls._clients[service_name]
    
    @classmethod
    def clear_cache(cls):
        """클라이언트 캐시 초기화"""
        cls._clients.clear()


# asyncio import 추가
import asyncio

