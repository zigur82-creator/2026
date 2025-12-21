"""
공통 예외 클래스
"""
from typing import Optional, Dict, Any


class BaseServiceException(Exception):
    """서비스 기본 예외"""
    def __init__(
        self,
        message: str,
        status_code: int = 500,
        error_code: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.details = details or {}
        super().__init__(self.message)


class ServiceUnavailableException(BaseServiceException):
    """서비스 사용 불가 예외"""
    def __init__(self, service_name: str, message: Optional[str] = None):
        super().__init__(
            message or f"Service '{service_name}' is unavailable",
            status_code=503,
            error_code="SERVICE_UNAVAILABLE",
            details={"service_name": service_name}
        )


class ServiceTimeoutException(BaseServiceException):
    """서비스 타임아웃 예외"""
    def __init__(self, service_name: str, timeout: float = 30.0):
        super().__init__(
            f"Service '{service_name}' request timeout after {timeout}s",
            status_code=504,
            error_code="SERVICE_TIMEOUT",
            details={"service_name": service_name, "timeout": timeout}
        )


class ServiceCommunicationException(BaseServiceException):
    """서비스 통신 예외"""
    def __init__(self, service_name: str, original_error: Exception):
        super().__init__(
            f"Failed to communicate with service '{service_name}': {str(original_error)}",
            status_code=502,
            error_code="SERVICE_COMMUNICATION_ERROR",
            details={"service_name": service_name, "original_error": str(original_error)}
        )


class ValidationException(BaseServiceException):
    """유효성 검증 예외"""
    def __init__(self, message: str, field: Optional[str] = None):
        super().__init__(
            message,
            status_code=400,
            error_code="VALIDATION_ERROR",
            details={"field": field} if field else {}
        )


class AuthenticationException(BaseServiceException):
    """인증 예외"""
    def __init__(self, message: str = "Authentication failed"):
        super().__init__(
            message,
            status_code=401,
            error_code="AUTHENTICATION_ERROR"
        )


class AuthorizationException(BaseServiceException):
    """권한 예외"""
    def __init__(self, message: str = "Authorization failed"):
        super().__init__(
            message,
            status_code=403,
            error_code="AUTHORIZATION_ERROR"
        )

