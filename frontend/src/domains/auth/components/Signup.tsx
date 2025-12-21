import { useState } from 'react';
import { Form, Input, Button, Typography, message } from 'antd';
import { UserOutlined, LockOutlined, MailOutlined } from '@ant-design/icons';
import { useNavigate, Link } from 'react-router-dom';
import AuthLayout from '../../../layouts/AuthLayout';
import { signup } from '../api/auth';
import './Signup.css';

const { Title, Text } = Typography;

interface SignupFormValues {
  email: string;
  password: string;
  confirmPassword: string;
  name: string;
}

const Signup = () => {
  const [form] = Form.useForm<SignupFormValues>();
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSignup = async (values: SignupFormValues) => {
    try {
      setLoading(true);
      await signup({
        email: values.email,
        password: values.password,
        name: values.name,
      });

      message.success('회원가입에 성공했습니다. 로그인해주세요.');
      navigate('/login');
    } catch (error: any) {
      message.error(error.response?.data?.message || '회원가입에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="signup-container">
        <div className="signup-logo">
          <img 
            src="/icons/autoselling-logo.svg" 
            alt="AutoSelling Logo" 
            style={{ width: '120px', height: 'auto' }}
          />
        </div>
        <div className="signup-card">
          <div className="signup-inner">
            <Title level={4} style={{ margin: '0px 0px 24px 0px', color: '#fff', textAlign: 'center' }}>
              회원가입
            </Title>

            <Form
              form={form}
              layout="vertical"
              onFinish={handleSignup}
              size="large"
            >
              <Form.Item
                label={<span style={{ color: '#fff' }}>이름</span>}
                name="name"
                rules={[
                  { required: true, message: '이름을 입력해주세요.' },
                  { min: 2, message: '이름은 최소 2자 이상이어야 합니다.' },
                ]}
                style={{ marginBottom: 12 }}
              >
                <Input
                  prefix={<UserOutlined />}
                  placeholder="이름을 입력하세요"
                />
              </Form.Item>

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
                  prefix={<MailOutlined />}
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

              <Form.Item
                label={<span style={{ color: '#fff' }}>비밀번호 확인</span>}
                name="confirmPassword"
                dependencies={['password']}
                rules={[
                  { required: true, message: '비밀번호 확인을 입력해주세요.' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (!value || getFieldValue('password') === value) {
                        return Promise.resolve();
                      }
                      return Promise.reject(new Error('비밀번호가 일치하지 않습니다.'));
                    },
                  }),
                ]}
                style={{ marginBottom: 20 }}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="비밀번호를 다시 입력하세요"
                />
              </Form.Item>

              <Form.Item>
                <Button
                  type="primary"
                  htmlType="submit"
                  block
                  loading={loading}
                  style={{ marginTop: '20px' }}
                >
                  회원가입
                </Button>
              </Form.Item>
            </Form>

            <div className="signup-footer">
              <Text style={{ color: 'rgba(255, 255, 255, 0.6)' }}>
                이미 계정이 있으신가요?{' '}
                <Link to="/login" style={{ color: '#3F72F0' }}>
                  로그인
                </Link>
              </Text>
            </div>
          </div>
        </div>

        <div className="signup-copyright">
          <Text style={{ color: 'rgba(255, 255, 255, 0.4)', fontSize: '12px' }}>
            Copyrightⓒ AutoSelling Corporation. All Rights Reserved.
          </Text>
        </div>
      </div>
    </AuthLayout>
  );
};

export default Signup;





