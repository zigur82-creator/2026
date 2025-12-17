-- /admin/crawling-scheduler 페이지 권한 추가
-- 기존 데이터베이스에 누락된 권한을 추가하는 스크립트

-- 이미 존재하는지 확인 후 추가
IF NOT EXISTS (SELECT 1 FROM [dbo].[AS_PagePermissions] WHERE [PagePath] = '/admin/crawling-scheduler')
BEGIN
    INSERT INTO [dbo].[AS_PagePermissions] ([PagePath], [PageName], [Description], [RoleCode], [IsActive])
    VALUES ('/admin/crawling-scheduler', '스케줄러 관리', '스케줄러 관리 메인 페이지 (관리자 전용)', 'ADMIN', 1);
    
    PRINT '/admin/crawling-scheduler 페이지 권한이 추가되었습니다.';
END
ELSE
BEGIN
    PRINT '/admin/crawling-scheduler 페이지 권한이 이미 존재합니다.';
END

