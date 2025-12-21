import { useState } from 'react';
import { Form, Input, Button, Checkbox, Typography, Space, Divider, message } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useNavigate, Link } from 'react-router-dom';
import AuthLayout from '../../../layouts/AuthLayout';
import { login } from '../api/auth';
import './Login.css';

const { Title, Text } = Typography;

interface LoginFormValues {
  email: string;
  password: string;
  remember: boolean;
}

const Login = () => {
  const [form] = Form.useForm<LoginFormValues>();
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (values: LoginFormValues) => {
    try {
      setLoading(true);
      const response = await login({
        email: values.email,
        password: values.password,
      });

      // 토큰 저장
      if (response.data?.access_token) {
        if (values.remember) {
          localStorage.setItem('access_token', response.data.access_token);
          if (response.data.refresh_token) {
            localStorage.setItem('refresh_token', response.data.refresh_token);
          }
          // 사용자 정보 저장
          if (response.data?.user) {
            localStorage.setItem('user_info', JSON.stringify(response.data.user));
          }
        } else {
          sessionStorage.setItem('access_token', response.data.access_token);
          if (response.data.refresh_token) {
            sessionStorage.setItem('refresh_token', response.data.refresh_token);
          }
          // 사용자 정보 저장
          if (response.data?.user) {
            sessionStorage.setItem('user_info', JSON.stringify(response.data.user));
          }
        }
      }

      message.success('로그인에 성공했습니다.');
      navigate('/products');
    } catch (error: any) {
      message.error(error.response?.data?.message || '로그인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="login-container">
        <div className="login-logo">
          <img 
            src="/icons/autoselling-logo.svg" 
            alt="AutoSelling Logo" 
            style={{ width: '120px', height: 'auto' }}
          />
        </div>
        <div className="login-card">
          <div className="login-inner">
            <Title level={4} style={{ margin: '0px 0px 24px 0px', color: '#fff', textAlign: 'center' }}>
              로그인
            </Title>

            <Form
              form={form}
              layout="vertical"
              initialValues={{ remember: true }}
              onFinish={handleLogin}
              size="large"
            >
              <Form.Item
                label={<span style={{ color: '#fff' }}>이메일</span>}
                name="email"
                rules={[
                  { required: true, message: '이메일을 입력해주세요.' },
                  { type: 'email', message: '유효하지 않은 이메일 형식입니다.' },
                ]}
                style={{ marginBottom: 12 }}
              >
                <Input
                  prefix={<UserOutlined />}
                  placeholder="이메일을 입력하세요"
                />
              </Form.Item>

              <Form.Item
                label={<span style={{ color: '#fff' }}>비밀번호</span>}
                name="password"
                rules={[
                  { required: true, message: '비밀번호를 입력해주세요.' },
                  {
                    pattern: /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,15}$/,
                    message: '영문과 숫자를 혼용하여 8~15자로 입력해주세요.',
                  },
                ]}
                style={{ marginBottom: 12 }}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="비밀번호를 입력하세요"
                />
              </Form.Item>

              <Form.Item name="remember" valuePropName="checked" style={{ marginBottom: 20 }}>
                <Checkbox style={{ color: '#fff' }}>자동 로그인</Checkbox>
              </Form.Item>

              <Form.Item>
                <Button
                  type="primary"
                  htmlType="submit"
                  block
                  loading={loading}
                  style={{ marginTop: '20px' }}
                >
                  로그인
                </Button>
              </Form.Item>
            </Form>

            <div className="login-footer">
              <Text style={{ color: 'rgba(255, 255, 255, 0.6)' }}>
                계정이 없으신가요?{' '}
                <Link to="/signup" style={{ color: '#3F72F0' }}>
                  회원가입
                </Link>
              </Text>
            </div>
          </div>
        </div>

        <div className="login-copyright">
          <Text style={{ color: 'rgba(255, 255, 255, 0.4)', fontSize: '12px' }}>
            Copyrightⓒ AutoSelling Corporation. All Rights Reserved.
          </Text>
        </div>
      </div>
    </AuthLayout>
  );
};

export default Login;

