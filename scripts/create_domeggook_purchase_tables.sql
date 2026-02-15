-- 도매꾹 구매 자동화용 테이블
-- 실행: sqlcmd 또는 SSMS에서 실행

-- 1. 도매꾹 로그인 계정 (사용자별)
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'AS_DomeggookCredentials')
BEGIN
    CREATE TABLE dbo.AS_DomeggookCredentials (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        UserId INT NOT NULL,
        Username NVARCHAR(200) NOT NULL,
        PasswordEnc NVARCHAR(500) NULL,  -- 암호화 저장 권장
        IsActive BIT NOT NULL DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_DomeggookCredentials_User FOREIGN KEY (UserId) REFERENCES dbo.AS_Users(Id)
    );
    CREATE UNIQUE INDEX IX_DomeggookCredentials_UserId ON dbo.AS_DomeggookCredentials(UserId);
END
GO

-- 2. 도매꾹 구매 작업 (Job)
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'AS_DomeggookPurchaseJobs')
BEGIN
    CREATE TABLE dbo.AS_DomeggookPurchaseJobs (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        UserId INT NOT NULL,
        RegisteredProductId INT NULL,  -- 등록 상품 참조 (선택)
        ProductUrl NVARCHAR(1000) NOT NULL,
        OptionValue NVARCHAR(200) NULL,  -- 선택 옵션 value/code
        Quantity INT NOT NULL DEFAULT 1,
        Status NVARCHAR(50) NOT NULL DEFAULT 'pending',  -- pending, running, completed, failed
        ErrorMessage NVARCHAR(MAX) NULL,
        StartedAt DATETIME2 NULL,
        CompletedAt DATETIME2 NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_DomeggookPurchaseJobs_User FOREIGN KEY (UserId) REFERENCES dbo.AS_Users(Id),
        CONSTRAINT FK_DomeggookPurchaseJobs_RegisteredProduct FOREIGN KEY (RegisteredProductId) REFERENCES dbo.AS_RegisteredProducts(Id)
    );
    CREATE INDEX IX_DomeggookPurchaseJobs_Status ON dbo.AS_DomeggookPurchaseJobs(Status);
    CREATE INDEX IX_DomeggookPurchaseJobs_UserId ON dbo.AS_DomeggookPurchaseJobs(UserId);
END
GO
