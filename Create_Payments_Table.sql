-- ============================================
-- 결제 내역 관리 테이블 생성 (SQL Server)
-- 작성일: 2025-12-15
-- ============================================

-- ============================================
-- AS_Payments 테이블 생성
-- ============================================
IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[AS_Payments]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[AS_Payments] (
        [Id] INT IDENTITY(1,1) NOT NULL,
        [SubscriptionId] INT NOT NULL,
        [UserId] INT NOT NULL,
        [PlanId] INT NOT NULL,
        [PaymentMethod] NVARCHAR(100) NOT NULL, -- card, bank_transfer, virtual_account, etc.
        [PaymentStatus] NVARCHAR(50) NOT NULL DEFAULT 'pending', -- pending, completed, failed, refunded, cancelled
        [Amount] DECIMAL(18, 2) NOT NULL,
        [Currency] NVARCHAR(10) NOT NULL DEFAULT 'KRW',
        [PaymentDate] DATETIME NULL,
        [DueDate] DATETIME NULL,
        [TransactionId] NVARCHAR(200) NULL, -- 외부 결제 시스템 거래 ID
        [ReceiptNumber] NVARCHAR(100) NULL, -- 영수증 번호
        [PaymentGateway] NVARCHAR(100) NULL, -- 결제 게이트웨이 (iamport, toss, etc.)
        [PaymentDetails] NVARCHAR(MAX) NULL, -- 결제 상세 정보 (JSON 형식)
        [FailureReason] NVARCHAR(500) NULL, -- 결제 실패 사유
        [RefundAmount] DECIMAL(18, 2) NULL,
        [RefundDate] DATETIME NULL,
        [RefundReason] NVARCHAR(500) NULL,
        [Notes] NVARCHAR(MAX) NULL,
        [CreatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        [UpdatedAt] DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT [PK_AS_Payments] PRIMARY KEY CLUSTERED ([Id] ASC),
        CONSTRAINT [FK_AS_Payments_UserSubscriptions] FOREIGN KEY ([SubscriptionId]) 
            REFERENCES [dbo].[AS_UserSubscriptions] ([Id]) ON DELETE CASCADE,
        -- UserId는 AS_UserSubscriptions를 통해 간접적으로 참조되므로 직접 외래 키 제약 조건 제거 (순환 참조 방지)
        -- CONSTRAINT [FK_AS_Payments_Users] FOREIGN KEY ([UserId]) 
        --     REFERENCES [dbo].[AS_Users] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_AS_Payments_SubscriptionPlans] FOREIGN KEY ([PlanId]) 
            REFERENCES [dbo].[AS_SubscriptionPlans] ([Id])
    );

    -- 인덱스 생성
    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Payments_SubscriptionId' AND object_id = OBJECT_ID('dbo.AS_Payments'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Payments_SubscriptionId] 
        ON [dbo].[AS_Payments] ([SubscriptionId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Payments_UserId' AND object_id = OBJECT_ID('dbo.AS_Payments'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Payments_UserId] 
        ON [dbo].[AS_Payments] ([UserId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Payments_PlanId' AND object_id = OBJECT_ID('dbo.AS_Payments'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Payments_PlanId] 
        ON [dbo].[AS_Payments] ([PlanId]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Payments_PaymentStatus' AND object_id = OBJECT_ID('dbo.AS_Payments'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Payments_PaymentStatus] 
        ON [dbo].[AS_Payments] ([PaymentStatus]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Payments_PaymentDate' AND object_id = OBJECT_ID('dbo.AS_Payments'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Payments_PaymentDate] 
        ON [dbo].[AS_Payments] ([PaymentDate]);
    END

    IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_AS_Payments_TransactionId' AND object_id = OBJECT_ID('dbo.AS_Payments'))
    BEGIN
        CREATE NONCLUSTERED INDEX [IX_AS_Payments_TransactionId] 
        ON [dbo].[AS_Payments] ([TransactionId]);
    END

    PRINT 'AS_Payments 테이블이 생성되었습니다.';
END
ELSE
BEGIN
    PRINT 'AS_Payments 테이블이 이미 존재합니다.';
END

PRINT 'AS_Payments 테이블 생성 스크립트가 완료되었습니다.';

