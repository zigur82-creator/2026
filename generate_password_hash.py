"""
비밀번호 해시 생성 스크립트
"""
import bcrypt

# 비밀번호 "password"의 해시 생성
password = "password"
password_hash = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt(rounds=12)).decode('utf-8')

print("비밀번호: password")
print(f"해시: {password_hash}")
print("\nSQL 스크립트에 사용할 해시:")
print(f"DECLARE @PasswordHash NVARCHAR(255) = '{password_hash}';")



