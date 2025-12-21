import { useState, useEffect } from 'react';
import { Avatar, Dropdown, Typography, Button } from 'antd';
import { UserOutlined, LogoutOutlined, LoginOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { useNavigate, Link } from 'react-router-dom';
import { logout } from '../../domains/auth/api/auth';
import styled from 'styled-components';
import './HeaderProfile.css';

const { Text } = Typography;

const HeaderProfile = () => {
  const navigate = useNavigate();
  const [userName, setUserName] = useState<string>('');
  const [userEmail, setUserEmail] = useState<string>('');

  useEffect(() => {
    // 로컬 스토리지에서 사용자 정보 가져오기 (로그인 시 저장된 정보)
    const userInfo = localStorage.getItem('user_info') || sessionStorage.getItem('user_info');
    if (userInfo) {
      try {
        const user = JSON.parse(userInfo);
        if (user.name) {
          setUserName(user.name);
        }
        if (user.email) {
          setUserEmail(user.email);
        }
      } catch (e) {
        console.error('사용자 정보 파싱 실패:', e);
      }
    }
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user_info');
      sessionStorage.removeItem('access_token');
      sessionStorage.removeItem('refresh_token');
      sessionStorage.removeItem('user_info');
      navigate('/login');
    } catch (error) {
      console.error('로그아웃 실패:', error);
      // 에러가 발생해도 로컬 스토리지 정리 후 로그인 페이지로 이동
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user_info');
      sessionStorage.removeItem('access_token');
      sessionStorage.removeItem('refresh_token');
      sessionStorage.removeItem('user_info');
      navigate('/login');
    }
  };

  const items: MenuProps['items'] = [
    {
      key: 'logout',
      label: '로그아웃',
      icon: <LogoutOutlined />,
      onClick: handleLogout,
    },
  ];

  // 사용자 정보가 없으면 로그인 버튼 표시
  if (!userName && !userEmail) {
    return (
      <StyledProfileContainer>
        <Link to="/login">
          <LoginButton type="default" icon={<LoginOutlined />}>
            로그인
          </LoginButton>
        </Link>
      </StyledProfileContainer>
    );
  }

  return (
    <StyledProfileContainer>
      <Dropdown menu={{ items }} placement="bottomRight" trigger={['click']}>
        <ProfileContent>
          <Avatar
            size={36}
            icon={<UserOutlined />}
            className="profile-avatar"
          />
          <ProfileInfo>
            {userName && (
              <Text className="profile-text">{userName}</Text>
            )}
            {userEmail && (
              <Text className="profile-text profile-email">{userEmail}</Text>
            )}
          </ProfileInfo>
        </ProfileContent>
      </Dropdown>
    </StyledProfileContainer>
  );
};

const StyledProfileContainer = styled.div`
  display: flex;
  align-items: center;
  cursor: pointer;
  margin-left: 30px;

  .profile-avatar {
    background-color: rgba(255, 255, 255, 0.2);
    border: 1px solid rgba(255, 255, 255, 0.3);
    transition: all 0.3s ease;

    &:hover {
      background-color: rgba(255, 255, 255, 0.3);
      border-color: rgba(255, 255, 255, 0.5);
    }
  }
`;

const ProfileContent = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px;
  border-radius: 4px;
  transition: background-color 0.3s ease;

  &:hover {
    background-color: rgba(255, 255, 255, 0.1);
  }
`;

const ProfileInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;

  .profile-text {
    color: rgba(255, 255, 255, 0.9);
    font-size: 12px;
    font-weight: 400;
    line-height: 1.2;
    margin: 0;
  }

  .profile-email {
    color: rgba(255, 255, 255, 0.7);
    font-size: 11px;
  }
`;

const LoginButton = styled(Button)`
  color: rgba(255, 255, 255, 0.9);
  border-color: rgba(255, 255, 255, 0.3);
  background-color: rgba(255, 255, 255, 0.1);
  transition: all 0.3s ease;

  &:hover {
    color: #ffffff;
    border-color: rgba(255, 255, 255, 0.5);
    background-color: rgba(255, 255, 255, 0.2);
  }
`;

export default HeaderProfile;

