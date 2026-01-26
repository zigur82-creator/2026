-- ============================================
-- 사용자 베이직 요금제 구독 등록
-- 작성일: 2025-12-15
-- ============================================

-- 1. 베이직 요금제 ID 확인
DECLARE @BasicPlanId INT;
SELECT @BasicPlanId = [Id] FROM [dbo].[AS_SubscriptionPlans] WHERE [PlanCode] = 'basic';

IF @BasicPlanId IS NULL
BEGIN
    PRINT '베이직 요금제를 찾을 수 없습니다.';
    RETURN;
END

PRINT '베이직 요금제 ID: ' + CAST(@BasicPlanId AS NVARCHAR(10));

-- 2. 사용자 ID 확인 (lasidos@naver.com)
DECLARE @UserId INT = 1; -- 유지혁 사용자 ID

-- 사용자 존재 확인
IF NOT EXISTS (SELECT 1 FROM [dbo].[AS_Users] WHERE [Id] = @UserId)
BEGIN
    PRINT '사용자를 찾을 수 없습니다.';
    RETURN;
END

-- 3. 기존 활성 구독이 있는지 확인
DECLARE @ExistingSubscriptionId INT;
SELECT @ExistingSubscriptionId = [Id] 
FROM [dbo].[AS_UserSubscriptions] 
WHERE [UserId] = @UserId AND [Status] = 'active';

IF @ExistingSubscriptionId IS NOT NULL
BEGIN
    PRINT '이미 활성 구독이 존재합니다. 구독 ID: ' + CAST(@ExistingSubscriptionId AS NVARCHAR(10));
    PRINT '기존 구독을 취소하고 새 구독을 생성하시겠습니까?';
    -- 기존 구독 취소
    UPDATE [dbo].[AS_UserSubscriptions]
    SET [Status] = 'cancelled',
        [UpdatedAt] = GETDATE()
    WHERE [Id] = @ExistingSubscriptionId;
    PRINT '기존 구독이 취소되었습니다.';
END

-- 4. 새 구독 생성
DECLARE @NewSubscriptionId INT;
DECLARE @StartDate DATETIME = GETDATE();
DECLARE @EndDate DATETIME = DATEADD(MONTH, 1, @StartDate); -- 1개월 후
DECLARE @PlanPrice DECIMAL(18, 2);

-- 요금제 가격 조회
SELECT @PlanPrice = [Price] 
FROM [dbo].[AS_SubscriptionPlans] 
WHERE [Id] = @BasicPlanId;

INSERT INTO [dbo].[AS_UserSubscriptions] (
    [UserId],
    [PlanId],
    [Status],
    [StartDate],
    [EndDate],
    [AutoRenewal],
    [PaymentMethod],
    [LastPaymentDate],
    [NextPaymentDate],
    [TotalAmount],
    [Notes],
    [CreatedAt],
    [UpdatedAt]
)
VALUES (
    @UserId,
    @BasicPlanId,
    'active',
    @StartDate,
    @EndDate,
    1, -- 자동 갱신 활성화
    'card', -- 결제 수단
    @StartDate, -- 마지막 결제일
    @EndDate, -- 다음 결제일
    @PlanPrice,
    N'베이직 요금제 구독 등록',
    GETDATE(),
    GETDATE()
);

SET @NewSubscriptionId = SCOPE_IDENTITY();
PRINT '구독이 생성되었습니다. 구독 ID: ' + CAST(@NewSubscriptionId AS NVARCHAR(10));

-- 5. 초기 결제 내역 생성
INSERT INTO [dbo].[AS_Payments] (
    [SubscriptionId],
    [UserId],
    [PlanId],
    [PaymentMethod],
    [PaymentStatus],
    [Amount],
    [Currency],
    [PaymentDate],
    [DueDate],
    [TransactionId],
    [ReceiptNumber],
    [PaymentGateway],
    [PaymentDetails],
    [Notes],
    [CreatedAt],
    [UpdatedAt]
)
VALUES (
    @NewSubscriptionId,
    @UserId,
    @BasicPlanId,
    'card',
    'completed',
    @PlanPrice,
    'KRW',
    @StartDate,
    @EndDate,
    'INIT-' + CAST(@NewSubscriptionId AS NVARCHAR(10)) + '-' + FORMAT(GETDATE(), 'yyyyMMddHHmmss'),
    'RECEIPT-' + CAST(@NewSubscriptionId AS NVARCHAR(10)),
    'system',
    N'{"type": "initial_subscription", "subscription_id": ' + CAST(@NewSubscriptionId AS NVARCHAR(10)) + '}',
    N'베이직 요금제 초기 구독 결제',
    GETDATE(),
    GETDATE()
);

PRINT '결제 내역이 생성되었습니다.';

-- 6. 결과 확인
SELECT 
    us.[Id] AS SubscriptionId,
    u.[Name] AS UserName,
    u.[Email] AS UserEmail,
    sp.[PlanName],
    sp.[PlanCode],
    us.[Status],
    us.[StartDate],
    us.[EndDate],
    us.[TotalAmount],
    p.[Id] AS PaymentId,
    p.[PaymentStatus],
    p.[Amount] AS PaymentAmount,
    p.[PaymentDate]
FROM [dbo].[AS_UserSubscriptions] us
INNER JOIN [dbo].[AS_Users] u ON us.[UserId] = u.[Id]
INNER JOIN [dbo].[AS_SubscriptionPlans] sp ON us.[PlanId] = sp.[Id]
LEFT JOIN [dbo].[AS_Payments] p ON us.[Id] = p.[SubscriptionId] AND p.[PaymentStatus] = 'completed'
WHERE us.[Id] = @NewSubscriptionId;

PRINT '베이직 요금제 구독 등록이 완료되었습니다.';














