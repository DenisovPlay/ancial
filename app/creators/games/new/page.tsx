import { Suspense } from 'react';
import { SkeletonFields } from '../../../components/skeletons';
import GameSubmission from './game-submission';

export default function GameSubmissionPage() {
  return <Suspense fallback={<SkeletonFields />}><GameSubmission /></Suspense>;
}
