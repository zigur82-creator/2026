-- 공급사명 관리 테이블 생성
CREATE TABLE IF NOT EXISTS AS_SupplierNames (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Name VARCHAR(200) NOT NULL UNIQUE COMMENT '공급사명',
    IsEnabled TINYINT(1) NOT NULL DEFAULT 1 COMMENT '활성화 여부',
    Description VARCHAR(500) NULL COMMENT '설명',
    CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정일시',
    INDEX idx_name (Name),
    INDEX idx_is_enabled (IsEnabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='공급사명 관리 (제목에서 제거할 공급사명 목록)';

-- 기본 공급사명 데이터 삽입
INSERT INTO AS_SupplierNames (Name, IsEnabled, Description) VALUES
('도매꾹', 1, '도매꾹 플랫폼명'),
('제이몰', 1, '제이몰 공급사'),
('[도매꾹]', 1, '도매꾹 플랫폼명 (대괄호 포함)'),
('(도매꾹)', 1, '도매꾹 플랫폼명 (소괄호 포함)'),
('【도매꾹】', 1, '도매꾹 플랫폼명 (특수괄호 포함)')
ON DUPLICATE KEY UPDATE UpdatedAt = CURRENT_TIMESTAMP;
