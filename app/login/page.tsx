import LoginPage from '../../components/login-page';

type LoginRouteProps = {
  searchParams?: {
    next?: string | string[];
  };
};

export default function LoginRoute({ searchParams }: LoginRouteProps) {
  const requestedPath = Array.isArray(searchParams?.next)
    ? searchParams.next[0]
    : searchParams?.next;

  return <LoginPage requestedPath={requestedPath} />;
}
