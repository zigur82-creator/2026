#!/usr/bin/env python3
"""
모든 import 경로를 일괄 수정
"""
import re
from pathlib import Path

FRONTEND_SRC = Path("frontend/src")

def fix_imports_in_file(file_path: Path):
    """파일의 import 경로를 수정"""
    try:
        content = file_path.read_text(encoding='utf-8')
        original_content = content
        
        # 파일의 깊이 계산 (domains/xxx/components/...)
        rel_path = file_path.relative_to(FRONTEND_SRC)
        parts = rel_path.parts
        
        # 깊이에 따른 상대 경로 계산
        if 'domains' in parts:
            # domains/xxx/components/... 또는 domains/xxx/api/...
            depth = len([p for p in parts if p not in ['domains', 'components', 'api', 'hooks']])
            # shared까지 가려면 domains에서 올라가야 함
            shared_depth = depth + 2  # domains/xxx/components -> shared
        else:
            # layouts 등은 별도 처리
            depth = len(parts) - 1
        
        # 상대 경로 생성
        if 'domains' in parts and 'components' in parts:
            # domains/xxx/components/file.tsx -> ../../../../shared/...
            shared_prefix = '../' * (depth + 1)
        elif 'domains' in parts and 'api' in parts:
            # domains/xxx/api/file.ts -> ../../../shared/...
            shared_prefix = '../' * (depth + 2)
        else:
            shared_prefix = '../' * depth
        
        # 패턴별 교체
        replacements = [
            # ./base -> ../../../../shared/components/base (도메인 컴포넌트에서)
            (r"from\s+(['\"])(\./base)", f"from \\1{shared_prefix}shared/components/base"),
            # ../base -> ../../../shared/components/base
            (r"from\s+(['\"])(\.\./base)", f"from \\1{shared_prefix}shared/components/base"),
            # ./layout -> ../../../../shared/components/layout
            (r"from\s+(['\"])(\./layout)", f"from \\1{shared_prefix}shared/components/layout"),
            # ../layout -> ../../../shared/components/layout
            (r"from\s+(['\"])(\.\./layout)", f"from \\1{shared_prefix}shared/components/layout"),
        ]
        
        for pattern, replacement in replacements:
            content = re.sub(pattern, replacement, content)
        
        if content != original_content:
            file_path.write_text(content, encoding='utf-8')
            return True
        return False
        
    except Exception as e:
        print(f"Error processing {file_path}: {e}")
        return False

# 모든 TypeScript/TSX 파일 찾기
tsx_files = list(FRONTEND_SRC.rglob("*.tsx")) + list(FRONTEND_SRC.rglob("*.ts"))

fixed_count = 0
for file_path in tsx_files:
    if fix_imports_in_file(file_path):
        fixed_count += 1
        print(f"Fixed: {file_path.relative_to(FRONTEND_SRC)}")

print(f"\nFixed {fixed_count} files")







